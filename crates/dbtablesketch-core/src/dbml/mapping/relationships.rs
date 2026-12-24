//! Relationships, from `Ref` blocks and from the `ref` settings of columns.

use std::collections::HashMap;
use std::collections::hash_map::Entry;

use rowan::{TextRange, TextSize};

use super::super::syntax_kind::SyntaxKind;
use super::super::syntax_view::{
    EndpointSyntax, NamedSyntax, RelationshipOperatorSyntax, RelationshipSyntax, SettingSyntax,
    SyntaxView, SyntaxWithSettings, dotted_text, range_of_names,
};
use super::outside_relationships::{HalfFoundRelationship, table_name_keys};
use super::{MappedTable, Mapping, MappingProblemKind, last_name, last_setting, setting_text};
use crate::model::{Id, ReferentialAction, Relationship, RelationshipEnd, RelationshipKind};

/// A `ref` setting of a column, whose other side is found once every table has its columns.
pub(super) struct ColumnRelationship<'tree> {
    pub(super) column_id: Id,
    /// Where the setting's value stands.
    pub(super) range: TextRange,
    pub(super) operator: RelationshipOperatorSyntax<'tree>,
    pub(super) other_side: EndpointSyntax<'tree>,
}

/// The pairs of columns a relationship links, the same from whichever side it is written.
pub(in crate::dbml) type LinkedColumns<'schema> = Vec<(&'schema str, &'schema str)>;

impl Mapping {
    /// Makes the relationships: those written on columns first, then those of the blocks (D17 of
    /// the dbml-parser plan). One with a missing table or column is left out.
    pub(super) fn read_relationships<'tree>(
        &mut self,
        tables: &[MappedTable],
        blocks: impl Iterator<Item = RelationshipSyntax<'tree>>,
    ) -> Vec<Relationship> {
        let mut found: Vec<(TextRange, Relationship)> = Vec::new();
        let table_name_keys = table_name_keys(tables);
        for mapped_table in tables {
            for written in &mapped_table.column_relationships {
                let left = RelationshipEnd {
                    table_id: mapped_table.table.id.clone(),
                    column_ids: vec![written.column_id.clone()],
                };
                let Some(right) = self.find_end(tables, &written.other_side) else {
                    let half_found = HalfFoundRelationship {
                        found_side: left,
                        is_found_side_left: true,
                        operator: &written.operator,
                        other_side: &written.other_side,
                        name: None,
                        settings: &[],
                    };
                    self.keep_outside_relationship(half_found, &table_name_keys);
                    continue;
                };
                if !self.have_equal_column_counts(written.range, &left, &right) {
                    continue;
                }
                let relationship = self.new_relationship(left, &written.operator, right, None, &[]);
                found.extend(relationship.map(|relationship| (written.range, relationship)));
            }
        }
        for block in blocks {
            let block_settings = block.settings();
            let mut block_name = last_name(block.name());
            for line in block.lines() {
                // The name is the first line's, also when that one is left out.
                let name = block_name.take();
                let (Some(left_side), Some(operator), Some(right_side)) =
                    (line.left_side(), line.operator(), line.right_side())
                else {
                    continue;
                };
                let sides_range = left_side.range().cover(right_side.range());
                // The last setting of a name counts, so the line's win over the block's.
                let settings = [block_settings.clone(), line.settings()].concat();
                let ends = (
                    self.find_end(tables, &left_side),
                    self.find_end(tables, &right_side),
                );
                let (left, right) = match ends {
                    (Some(left), Some(right)) => (left, right),
                    (None, None) => continue,
                    (Some(found_side), None) => {
                        let half_found = HalfFoundRelationship {
                            found_side,
                            is_found_side_left: true,
                            operator: &operator,
                            other_side: &right_side,
                            name,
                            settings: &settings,
                        };
                        self.keep_outside_relationship(half_found, &table_name_keys);
                        continue;
                    }
                    (None, Some(found_side)) => {
                        let half_found = HalfFoundRelationship {
                            found_side,
                            is_found_side_left: false,
                            operator: &operator,
                            other_side: &left_side,
                            name,
                            settings: &settings,
                        };
                        self.keep_outside_relationship(half_found, &table_name_keys);
                        continue;
                    }
                };
                if !self.have_equal_column_counts(sides_range, &left, &right) {
                    continue;
                }
                let relationship = self.new_relationship(left, &operator, right, name, &settings);
                found.extend(relationship.map(|relationship| (sides_range, relationship)));
            }
        }
        // Of a link written twice, the first one stays (D18).
        let mut first_places: HashMap<LinkedColumns, TextSize> = HashMap::new();
        let earlier_places: Vec<Option<TextSize>> = found
            .iter()
            .map(
                |(range, relationship)| match first_places.entry(linked_columns(relationship)) {
                    Entry::Occupied(first_place) => Some(*first_place.get()),
                    Entry::Vacant(free) => {
                        free.insert(range.start());
                        None
                    }
                },
            )
            .collect();
        let mut relationships = Vec::with_capacity(found.len());
        for ((range, relationship), earlier_place) in found.into_iter().zip(earlier_places) {
            match earlier_place {
                Some(first_place) => {
                    self.report(range, MappingProblemKind::LinkedBefore { first_place });
                }
                None => relationships.push(relationship),
            }
        }
        relationships
    }

    /// Whether the sides have as many columns as each other, or a report that they do not.
    fn have_equal_column_counts(
        &mut self,
        range: TextRange,
        left: &RelationshipEnd,
        right: &RelationshipEnd,
    ) -> bool {
        let (left_count, right_count) = (left.column_ids.len(), right.column_ids.len());
        if left_count != right_count {
            self.report(
                range,
                MappingProblemKind::DifferentColumnCounts {
                    left_count,
                    right_count,
                },
            );
        }
        left_count == right_count
    }

    /// The table and columns an endpoint names; `None` and a report when one of them is missing.
    fn find_end(
        &mut self,
        tables: &[MappedTable],
        endpoint: &EndpointSyntax,
    ) -> Option<RelationshipEnd> {
        let (table_name, columns) = endpoint.table_and_columns();
        if range_of_names(&table_name).is_none() {
            let name = dotted_text(&columns);
            self.report(
                endpoint.range(),
                MappingProblemKind::SideWithoutTable { name },
            );
            return None;
        }
        let mapped_table = tables.get(self.find_table(&table_name)?)?;
        if columns.is_empty() {
            self.report(endpoint.range(), MappingProblemKind::SideWithoutColumns);
            return None;
        }
        // Every missing column is reported, not only the first.
        let found_columns: Vec<Option<Id>> = columns
            .iter()
            .map(|column| self.find_column(mapped_table, column))
            .collect();
        let column_ids = found_columns.into_iter().collect::<Option<Vec<Id>>>()?;
        Some(RelationshipEnd {
            table_id: mapped_table.table.id.clone(),
            column_ids,
        })
    }

    /// Makes a relationship as the model stores it: the side with the foreign key is `from`, so
    /// one to many has its sides swapped. `None` when the operator has no sign.
    fn new_relationship(
        &mut self,
        left: RelationshipEnd,
        operator: &RelationshipOperatorSyntax,
        right: RelationshipEnd,
        name: Option<String>,
        settings: &[SettingSyntax],
    ) -> Option<Relationship> {
        let (kind, is_swapped) = match operator.sign()? {
            SyntaxKind::GreaterThan => (RelationshipKind::ManyToOne, false),
            SyntaxKind::LessThan => (RelationshipKind::ManyToOne, true),
            SyntaxKind::Minus => (RelationshipKind::OneToOne, false),
            SyntaxKind::ManyToMany => (RelationshipKind::ManyToMany, false),
            _ => return None,
        };
        let left = (left, operator.is_left_optional());
        let right = (right, operator.is_right_optional());
        let ((from, from_optional), (to, to_optional)) = if is_swapped {
            (right, left)
        } else {
            (left, right)
        };
        Some(Relationship {
            id: self.next_id(),
            name,
            kind,
            from,
            to,
            from_optional,
            to_optional,
            on_delete: referential_action(settings, "delete"),
            on_update: referential_action(settings, "update"),
            color: last_setting(settings, "color").and_then(|setting| setting.value()?.color()),
            comment: setting_text(settings, "note").unwrap_or_default(),
        })
    }
}

/// The action the last setting of this name gives (`delete: set null`).
pub(super) fn referential_action(
    settings: &[SettingSyntax],
    name: &str,
) -> Option<ReferentialAction> {
    let words = last_setting(settings, name)?.value()?.words()?;
    match words.to_lowercase().as_str() {
        "cascade" => Some(ReferentialAction::Cascade),
        "restrict" => Some(ReferentialAction::Restrict),
        "set null" => Some(ReferentialAction::SetNull),
        "set default" => Some(ReferentialAction::SetDefault),
        "no action" => Some(ReferentialAction::NoAction),
        _ => None,
    }
}

/// What `relationship` links, to tell it from others.
pub(in crate::dbml) fn linked_columns(relationship: &Relationship) -> LinkedColumns<'_> {
    linked_ends(&relationship.from, &relationship.to)
}

/// `linked_columns` of a relationship with these ends.
pub(in crate::dbml) fn linked_ends<'schema>(
    from: &'schema RelationshipEnd,
    to: &'schema RelationshipEnd,
) -> LinkedColumns<'schema> {
    fn sorted_pairs<'schema>(
        first: &'schema RelationshipEnd,
        second: &'schema RelationshipEnd,
    ) -> LinkedColumns<'schema> {
        let second_ids = second.column_ids.iter().map(String::as_str);
        let mut pairs: LinkedColumns = first
            .column_ids
            .iter()
            .map(String::as_str)
            .zip(second_ids)
            .collect();
        pairs.sort_unstable();
        pairs
    }
    let forward = sorted_pairs(from, to);
    let backward = sorted_pairs(to, from);
    forward.min(backward)
}
