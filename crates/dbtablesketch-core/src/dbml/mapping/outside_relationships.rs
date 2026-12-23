//! Relationships to a table the text does not have. The diagram an import goes into can have it
//! (IM-13), so what the text says about them is kept beside the report that there is none.

use std::collections::HashSet;

use rowan::TextRange;

use super::super::syntax_kind::SyntaxKind;
use super::super::syntax_view::{
    EndpointSyntax, RelationshipOperatorSyntax, SettingSyntax, range_of_names,
};
use super::relationships::referential_action;
use super::{MappedTable, Mapping, QualifiedName};
use crate::defaults::name_key;
use crate::model::{ReferentialAction, RelationshipEnd};

/// A foreign key of the text's own table to a table the text does not have.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OutsideRelationship {
    /// Where the missing table's name stands.
    pub table_range: TextRange,
    /// The relationship's name.
    pub name: Option<String>,
    /// The table with the foreign key, and its columns.
    pub from: RelationshipEnd,
    /// The missing table's schema as written.
    pub to_schema: Option<String>,
    /// The missing table.
    pub to_table: String,
    /// The columns it is said to have.
    pub to_columns: Vec<String>,
    /// What deleting a row there does.
    pub on_delete: Option<ReferentialAction>,
    /// What changing a key there does.
    pub on_update: Option<ReferentialAction>,
}

/// The names the text's tables have, whatever their case.
pub(super) fn table_name_keys(tables: &[MappedTable]) -> HashSet<String> {
    let names = tables
        .iter()
        .map(|mapped_table| &mapped_table.qualified_name);
    names
        .flat_map(|name| [name_key(&name.text()), name_key(&name.name)])
        .collect()
}

/// A relationship with one side found and the other one not.
pub(super) struct HalfFoundRelationship<'written, 'tree> {
    /// The side that was found.
    pub(super) found_side: RelationshipEnd,
    /// Whether it stands before the operator.
    pub(super) is_found_side_left: bool,
    pub(super) operator: &'written RelationshipOperatorSyntax<'tree>,
    /// The side that was not found.
    pub(super) other_side: &'written EndpointSyntax<'tree>,
    pub(super) name: Option<String>,
    pub(super) settings: &'written [SettingSyntax<'tree>],
}

impl Mapping {
    /// Keeps the relationship when it is a foreign key of the found side and no table of the text
    /// can be meant by the other side's name.
    pub(super) fn keep_outside_relationship(
        &mut self,
        relationship: HalfFoundRelationship,
        table_name_keys: &HashSet<String>,
    ) {
        let has_foreign_key = match relationship.operator.sign() {
            Some(SyntaxKind::GreaterThan) => relationship.is_found_side_left,
            Some(SyntaxKind::LessThan) => !relationship.is_found_side_left,
            Some(SyntaxKind::Minus) => true,
            _ => false,
        };
        let (table_name, columns) = relationship.other_side.table_and_columns();
        let has_columns =
            !columns.is_empty() && columns.iter().all(|column| !column.text.is_empty());
        let Some(table_range) = range_of_names(&table_name) else {
            return;
        };
        let mut name_parts: Vec<String> = table_name.into_iter().map(|part| part.text).collect();
        let is_in_text = QualifiedName::from_parts(name_parts.clone())
            .is_none_or(|name| table_name_keys.contains(&name_key(&name.text())));
        let Some(to_table) = name_parts.pop() else {
            return;
        };
        if !has_foreign_key || !has_columns || is_in_text {
            return;
        }
        self.outside_relationships.push(OutsideRelationship {
            table_range,
            name: relationship.name,
            from: relationship.found_side,
            to_schema: name_parts.pop().filter(|name| !name.is_empty()),
            to_table,
            to_columns: columns.into_iter().map(|column| column.text).collect(),
            on_delete: referential_action(relationship.settings, "delete"),
            on_update: referential_action(relationship.settings, "update"),
        });
    }
}
