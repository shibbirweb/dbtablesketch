//! What the migrations of every framework share (EX-03, EX-05): the order of the tables with their
//! foreign keys, and what a table's file says otherwise than the diagram.

use std::collections::{HashMap, HashSet};

use super::primary_key::primary_key_column_ids;
use super::refused_by_database::{
    foreign_key_text, is_refused_enum, refused_action_texts, refused_counter_texts,
    refused_enum_text,
};
use super::sql::{SqlDialect, SqlWriter, many_to_many_text, on_one_line};
use super::table_order::tables_by_dependency;
use crate::model::{Column, Diagram, IndexPart, Relationship, RelationshipKind, Table};

/// A foreign key of the export with the table it names.
#[derive(Clone, Copy)]
pub(super) struct ForeignKey<'document> {
    pub relationship: &'document Relationship,
    pub to: &'document Table,
}

pub(super) fn is_foreign_key(relationship: &Relationship) -> bool {
    relationship.kind != RelationshipKind::ManyToMany
}

/// The tables in the order of their files, and the foreign keys that come after all of them.
pub(super) struct MigrationOrder<'document> {
    document: &'document Diagram,
    pub tables: Vec<&'document Table>,
    late_foreign_keys: Vec<&'document Relationship>,
    late_foreign_key_ids: HashSet<&'document str>,
}

impl<'document> MigrationOrder<'document> {
    pub(super) fn new(document: &'document Diagram, sql: &dyn SqlDialect) -> Self {
        let order = tables_by_dependency(document);
        // Where foreign keys stand in the table, they may name one that comes later.
        let late_foreign_keys = if sql.foreign_keys_in_table() {
            Vec::new()
        } else {
            order.late_foreign_keys
        };
        Self {
            document,
            tables: order.tables,
            late_foreign_key_ids: late_foreign_keys
                .iter()
                .map(|relationship| relationship.id.as_str())
                .collect(),
            late_foreign_keys,
        }
    }

    /// The foreign keys the table's own file writes.
    pub(super) fn foreign_keys_of(
        &self,
        table: &Table,
        writer: &SqlWriter<'document>,
    ) -> Vec<ForeignKey<'document>> {
        self.document
            .schema
            .relationships
            .iter()
            .filter(|relationship| {
                relationship.from.table_id == table.id
                    && is_foreign_key(relationship)
                    && !self.late_foreign_key_ids.contains(relationship.id.as_str())
            })
            .filter_map(|relationship| {
                let to = *writer.tables.get(relationship.to.table_id.as_str())?;
                Some(ForeignKey { relationship, to })
            })
            .collect()
    }

    /// The late keys of each table, in the order of its first one.
    pub(super) fn late_foreign_keys_by_table(
        &self,
        writer: &SqlWriter<'document>,
    ) -> Vec<(&'document Table, Vec<ForeignKey<'document>>)> {
        let mut keys_by_table: Vec<(&Table, Vec<ForeignKey<'_>>)> = Vec::new();
        let mut place_of_table: HashMap<&str, usize> = HashMap::new();
        for relationship in &self.late_foreign_keys {
            let from = writer.tables.get(relationship.from.table_id.as_str());
            let to = writer.tables.get(relationship.to.table_id.as_str());
            let (Some(from), Some(to)) = (from, to) else {
                continue;
            };
            let place = *place_of_table.entry(from.id.as_str()).or_insert_with(|| {
                keys_by_table.push((from, Vec::new()));
                keys_by_table.len() - 1
            });
            keys_by_table[place].1.push(ForeignKey { relationship, to });
        }
        keys_by_table
    }
}

/// What the files say otherwise than the diagram, from the diagram before anything was cut.
pub(super) struct TableChanges<'document> {
    whole_document: &'document Diagram,
    /// The tables of the whole diagram, for the foreign keys that leave the export.
    whole_tables: HashMap<&'document str, &'document Table>,
}

impl<'document> TableChanges<'document> {
    pub(super) fn new(whole_document: &'document Diagram) -> Self {
        Self {
            whole_document,
            whole_tables: whole_document
                .schema
                .tables
                .iter()
                .map(|table| (table.id.as_str(), table))
                .collect(),
        }
    }

    /// The comments at the top of the table's file, one line each.
    pub(super) fn comments(&self, table: &Table, writer: &SqlWriter<'_>) -> Vec<String> {
        let mut texts = Vec::new();
        let sql = writer.sql;
        let dialect = self.whole_document.dialect;
        if let Some(whole_table) = self.whole_tables.get(table.id.as_str()) {
            let enums = &self.whole_document.schema.enums;
            texts.extend(
                whole_table
                    .columns
                    .iter()
                    .filter(|column| is_refused_enum(column, enums, sql))
                    .map(|column| refused_enum_text(column, dialect)),
            );
            texts.extend(refused_counter_texts(whole_table, dialect, sql));
        }
        for relationship in &self.whole_document.schema.relationships {
            if relationship.from.table_id != table.id {
                continue;
            }
            let Some(to) = self.whole_tables.get(relationship.to.table_id.as_str()) else {
                continue;
            };
            let is_exported = writer.tables.contains_key(to.id.as_str());
            if !is_foreign_key(relationship) {
                if is_exported {
                    texts.push(many_to_many_text(table, to));
                }
            } else if is_exported {
                texts.extend(refused_action_texts(relationship, table, to, dialect, sql));
            } else {
                texts.push(format!(
                    "{} is left out, since {} is not in this export",
                    foreign_key_text(relationship, table, to),
                    to.name
                ));
            }
        }
        texts.iter().map(|text| on_one_line(text)).collect()
    }
}

/// Whether a column counts with a key other than the first of the primary one, which has to be
/// made with it (MySQL, MariaDB).
pub(super) fn counts_outside_primary_key(table: &Table) -> bool {
    let primary_key = primary_key_column_ids(table);
    let starts_index = |column: &Column| {
        table.indexes.iter().any(|index| {
            matches!(
                index.parts.first(),
                Some(IndexPart::Column { column_id, .. }) if *column_id == column.id
            )
        })
    };
    table.columns.iter().any(|column| {
        column.auto_increment
            && match primary_key.first() {
                Some(first_column_id) => *first_column_id != column.id,
                None => column.unique || starts_index(column),
            }
    })
}
