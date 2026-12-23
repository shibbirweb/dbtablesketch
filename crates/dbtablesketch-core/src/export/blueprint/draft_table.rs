//! One model of a Laravel Blueprint draft while it is written (EX-04; `draft-table.ts`): the parts
//! of the exporter add their keys, relationships and indexes to it, and what they had to leave out.

use super::blueprint_columns::DraftEntry;
use super::model_names::DraftModel;
use crate::model::Table;

/// An entry under `indexes:`, `unique: room, number`.
pub(super) struct DraftIndex {
    pub word: &'static str,
    pub column_names: Vec<String>,
}

pub(super) struct DraftTable<'document> {
    pub table: &'document Table,
    pub model: DraftModel,
    /// The names of the columns in the draft, in their order.
    pub column_names: Vec<String>,
    pub entries: Vec<DraftEntry>,
    /// The entries under `relationships:`, by the word of their kind.
    pub belongs_to: Vec<String>,
    pub has_one: Vec<String>,
    pub has_many: Vec<String>,
    pub indexes: Vec<DraftIndex>,
    /// What the draft says otherwise than the diagram or not at all, a text each.
    pub omissions: Vec<String>,
}

impl DraftTable<'_> {
    /// The name in the draft of the column with this id.
    pub(super) fn column_name(&self, column_id: &str) -> Option<&str> {
        let place = self
            .table
            .columns
            .iter()
            .position(|column| column.id == column_id)?;
        self.column_names.get(place).map(String::as_str)
    }

    /// The definition of a column, unless the draft leaves it to `timestamps`.
    pub(super) fn definition_mut(&mut self, column_name: &str) -> Option<&mut String> {
        self.entries
            .iter_mut()
            .find(|entry| entry.key == column_name)
            .and_then(|entry| entry.definition.as_mut())
    }

    /// The definition of a column, empty when it has none of its own.
    pub(super) fn definition(&self, column_name: &str) -> &str {
        self.entries
            .iter()
            .find(|entry| entry.key == column_name)
            .and_then(|entry| entry.definition.as_deref())
            .unwrap_or_default()
    }
}

/// The word a definition begins with, `string` of `string:40 nullable`, and whether it has
/// attributes.
pub(super) fn first_word(definition: &str) -> &str {
    definition.split(' ').next().unwrap_or_default()
}
