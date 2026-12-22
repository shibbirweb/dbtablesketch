//! Relationships, from `Ref` blocks and from the `ref` settings of columns.

use std::collections::HashSet;

use super::super::syntax_kind::SyntaxKind;
use super::super::syntax_view::{
    EndpointSyntax, NamedSyntax, RelationshipOperatorSyntax, RelationshipSyntax, SettingSyntax,
    SyntaxWithSettings,
};
use super::{MappedTable, Mapping, last_name, last_setting, setting_text};
use crate::model::{Id, ReferentialAction, Relationship, RelationshipEnd, RelationshipKind};

/// A `ref` setting of a column, whose other side is found once every table has its columns.
pub(super) struct ColumnRelationship {
    pub(super) column_id: Id,
    pub(super) operator: RelationshipOperatorSyntax,
    pub(super) other_side: EndpointSyntax,
}

/// The pairs of columns a relationship links, the same from whichever side it is written.
type LinkedColumns = Vec<(Id, Id)>;

impl Mapping {
    /// Makes the relationships: those written on columns first, then those of the blocks (D17 of
    /// the dbml-parser plan). One with a missing table or column is left out.
    pub(super) fn read_relationships(
        &mut self,
        tables: &[MappedTable],
        blocks: impl Iterator<Item = RelationshipSyntax>,
    ) -> Vec<Relationship> {
        let mut found = Vec::new();
        for mapped_table in tables {
            for written in &mapped_table.column_relationships {
                let left = RelationshipEnd {
                    table_id: mapped_table.table.id.clone(),
                    column_ids: vec![written.column_id.clone()],
                };
                let right = self.find_end(tables, &written.other_side);
                found.extend(right.and_then(|right| {
                    self.new_relationship(left, &written.operator, right, None, &[])
                }));
            }
        }
        for block in blocks {
            let block_settings = block.settings();
            let mut block_name = last_name(block.name());
            for line in block.lines() {
                // The name is the first line's, also when that one is left out.
                let name = block_name.take();
                let (Some(left), Some(operator), Some(right)) =
                    (line.left_side(), line.operator(), line.right_side())
                else {
                    continue;
                };
                let (Some(left), Some(right)) =
                    (self.find_end(tables, &left), self.find_end(tables, &right))
                else {
                    continue;
                };
                // The last setting of a name counts, so the line's win over the block's.
                let settings = [block_settings.clone(), line.settings()].concat();
                found.extend(self.new_relationship(left, &operator, right, name, &settings));
            }
        }
        // Of a link written twice, the first one stays (D18).
        let mut linked_before: HashSet<LinkedColumns> = HashSet::new();
        found.retain(|relationship| linked_before.insert(linked_columns(relationship)));
        found
    }

    /// The table and columns an endpoint names; `None` when one of them is missing.
    fn find_end(
        &self,
        tables: &[MappedTable],
        endpoint: &EndpointSyntax,
    ) -> Option<RelationshipEnd> {
        let mapped_table = tables.get(self.table_lookup.find(endpoint.table_name_parts())?)?;
        let column_ids = endpoint
            .column_names()
            .iter()
            .map(|column_name| mapped_table.column_ids.get(column_name).cloned())
            .collect::<Option<Vec<Id>>>()?;
        Some(RelationshipEnd {
            table_id: mapped_table.table.id.clone(),
            column_ids,
        })
    }

    /// Makes a relationship as the model stores it: the side with the foreign key is `from`, so
    /// one to many has its sides swapped. `None` when the sides do not fit together.
    fn new_relationship(
        &mut self,
        left: RelationshipEnd,
        operator: &RelationshipOperatorSyntax,
        right: RelationshipEnd,
        name: Option<String>,
        settings: &[SettingSyntax],
    ) -> Option<Relationship> {
        if left.column_ids.is_empty() || left.column_ids.len() != right.column_ids.len() {
            return None;
        }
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
fn referential_action(settings: &[SettingSyntax], name: &str) -> Option<ReferentialAction> {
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

fn linked_columns(relationship: &Relationship) -> LinkedColumns {
    let sorted_pairs = |first: &RelationshipEnd, second: &RelationshipEnd| {
        let mut pairs: LinkedColumns = first
            .column_ids
            .iter()
            .cloned()
            .zip(second.column_ids.iter().cloned())
            .collect();
        pairs.sort();
        pairs
    };
    let forward = sorted_pairs(&relationship.from, &relationship.to);
    let backward = sorted_pairs(&relationship.to, &relationship.from);
    forward.min(backward)
}
