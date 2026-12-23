//! The primary key of a table as the exports write it (`primary-key.ts`).

use crate::model::{Id, IndexKind, IndexPart, Table};

/// The ids of the key's columns: the flagged columns, or the parts of the composite primary index.
pub fn primary_key_column_ids(table: &Table) -> Vec<Id> {
    let flagged: Vec<Id> = table
        .columns
        .iter()
        .filter(|column| column.primary_key)
        .map(|column| column.id.clone())
        .collect();
    if !flagged.is_empty() {
        return flagged;
    }
    table
        .indexes
        .iter()
        .find(|index| index.kind == IndexKind::Primary)
        .map(|primary| {
            primary
                .parts
                .iter()
                .filter_map(|part| match part {
                    IndexPart::Column { column_id, .. } => Some(column_id.clone()),
                    IndexPart::Expression { .. } => None,
                })
                .collect()
        })
        .unwrap_or_default()
}
