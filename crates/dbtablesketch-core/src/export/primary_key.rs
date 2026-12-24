//! The primary key of a table as the exports write it (`primary-key.ts`).

use super::sql::SqlDialect;
use crate::model::{Id, Index, IndexKind, IndexPart, Table};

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
    primary_index(table)
        .map(index_column_ids)
        .unwrap_or_default()
}

/// The columns of an index's parts.
fn index_column_ids(index: &Index) -> Vec<Id> {
    index
        .parts
        .iter()
        .filter_map(|part| match part {
            IndexPart::Column { column_id, .. } => Some(column_id.clone()),
            IndexPart::Expression { .. } => None,
        })
        .collect()
}

/// The index that says more of a table's primary key.
pub fn primary_index(table: &Table) -> Option<&Index> {
    table
        .indexes
        .iter()
        .find(|index| index.kind == IndexKind::Primary)
}

/// The name the primary key has of its own.
pub fn primary_key_name(table: &Table) -> Option<&str> {
    primary_index(table)?
        .name
        .as_deref()
        .filter(|name| !name.is_empty())
}

/// The primary index of a table, when its parts give the key's columns their order (SQL Server).
pub fn ordered_primary_index<'table>(
    table: &'table Table,
    sql: &dyn SqlDialect,
) -> Option<&'table Index> {
    primary_index(table).filter(|index| {
        sql.orders_primary_keys() && index.parts.len() == primary_key_column_ids(table).len()
    })
}

/// The primary key's columns in the order the database keeps.
pub fn ordered_key_column_ids(table: &Table, sql: &dyn SqlDialect) -> Vec<Id> {
    ordered_primary_index(table, sql)
        .map_or_else(|| primary_key_column_ids(table), index_column_ids)
}
