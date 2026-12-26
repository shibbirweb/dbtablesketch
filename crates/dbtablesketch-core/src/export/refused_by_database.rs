//! What a diagram may hold and its database refuses (EX-02.2, EX-03.5; `refused-by-database.ts`),
//! which would stop the script or every migration after it: the export is written from a copy
//! without it, and a comment at the table says what is different.

use super::primary_key::primary_key_column_ids;
use super::sql::SqlDialect;
use crate::model::{
    Column, ColumnType, Diagram, Dialect, Enum, Id, ReferentialAction, Relationship,
    RelationshipKind, Table, TypeParameter,
};

/// Whether the column counts: SQL Server's by either field of an identity column (CO-07).
fn counts(column: &Column, sql: &dyn SqlDialect) -> bool {
    column.auto_increment || (sql.counts_one_column() && column.identity.is_some())
}

/// The actions of a foreign key that the database refuses.
#[derive(Clone, Copy, Default)]
struct RefusedActions {
    on_delete: bool,
    on_update: bool,
}

/// MySQL and SQL Server take no `SET NULL` on a column that is never null. Without it the row of
/// the other table cannot be deleted, which is what the action comes to on such a column elsewhere.
fn refused_actions(
    relationship: &Relationship,
    from: &Table,
    sql: &dyn SqlDialect,
) -> RefusedActions {
    if sql.takes_set_null_on_required_columns() {
        return RefusedActions::default();
    }
    let primary_key = primary_key_column_ids(from);
    let is_required = from.columns.iter().any(|column| {
        relationship.from.column_ids.contains(&column.id)
            && (!column.nullable || counts(column, sql) || primary_key.contains(&column.id))
    });
    let is_refused = |action| is_required && action == Some(ReferentialAction::SetNull);
    RefusedActions {
        on_delete: is_refused(relationship.on_delete),
        on_update: is_refused(relationship.on_update),
    }
}

/// Whether the column's type is an enum or a set without values that the database refuses.
pub(super) fn is_refused_enum(column: &Column, enums: &[Enum], sql: &dyn SqlDialect) -> bool {
    if sql.takes_enums_without_values() {
        return false;
    }
    match &column.column_type {
        ColumnType::NamedEnum {
            enum_id,
            array_dims: 0,
        } => enums
            .iter()
            .find(|named_enum| named_enum.id == *enum_id)
            .is_none_or(|named_enum| named_enum.values.is_empty()),
        ColumnType::Named {
            name,
            array_dims: 0,
            values,
            ..
        } => {
            (name.eq_ignore_ascii_case("enum") || name.eq_ignore_ascii_case("set"))
                && values.as_ref().is_none_or(Vec::is_empty)
        }
        _ => false,
    }
}

/// The places of the counting columns after the first, where the database counts in only one
/// column of a table.
fn refused_counters(table: &Table, sql: &dyn SqlDialect) -> Vec<usize> {
    if !sql.counts_one_column() {
        return Vec::new();
    }
    table
        .columns
        .iter()
        .enumerate()
        .filter(|(_, column)| counts(column, sql) && sql.auto_increment(column).is_some())
        .map(|(position, _)| position)
        .skip(1)
        .collect()
}

/// What comments say of the counting columns that are refused, one text each.
pub(super) fn refused_counter_texts(
    table: &Table,
    dialect: Dialect,
    sql: &dyn SqlDialect,
) -> Vec<String> {
    refused_counters(table, sql)
        .into_iter()
        .map(|position| {
            format!(
                "The column {} does not count, since {} counts in only one column of a table",
                table.columns[position].name,
                dialect.display_name()
            )
        })
        .collect()
}

/// Whether the database refuses the whole table, since it has no columns.
pub(super) fn is_refused_table(table: &Table, sql: &dyn SqlDialect) -> bool {
    table.columns.is_empty() && !sql.creates_tables_without_columns()
}

/// What a comment says of a table that is refused.
pub(super) fn refused_table_text(table: &Table, dialect: Dialect) -> String {
    format!(
        "The table {} has no columns, which {} refuses, so it is not created",
        table.name,
        dialect.display_name()
    )
}

/// What a comment says of a column whose enum is refused.
pub(super) fn refused_enum_text(column: &Column, dialect: Dialect) -> String {
    format!(
        "The column {} is an enum without values, which {} refuses, so it is a varchar(255)",
        column.name,
        dialect.display_name()
    )
}

/// A foreign key as a comment names it.
pub(super) fn foreign_key_text(relationship: &Relationship, from: &Table, to: &Table) -> String {
    let names_of = |table: &Table, column_ids: &[Id]| {
        let names: Vec<&str> = column_ids
            .iter()
            .map(|column_id| {
                table
                    .columns
                    .iter()
                    .find(|column| column.id == *column_id)
                    .map_or(column_id.as_str(), |column| column.name.as_str())
            })
            .collect();
        names.join(", ")
    };
    let name = match relationship.name.as_deref() {
        Some(name) if !name.is_empty() => format!(" {name}"),
        _ => String::new(),
    };
    format!(
        "The foreign key{name} ({}) to {} ({})",
        names_of(from, &relationship.from.column_ids),
        to.name,
        names_of(to, &relationship.to.column_ids)
    )
}

/// What comments say of a foreign key's actions that are refused, one text each.
pub(super) fn refused_action_texts(
    relationship: &Relationship,
    from: &Table,
    to: &Table,
    dialect: Dialect,
    sql: &dyn SqlDialect,
) -> Vec<String> {
    let refused = refused_actions(relationship, from, sql);
    [
        (refused.on_delete, "ON DELETE"),
        (refused.on_update, "ON UPDATE"),
    ]
    .into_iter()
    .filter(|(is_refused, _)| *is_refused)
    .map(|(_, words)| {
        format!(
            "{} has no {words} SET NULL, which {} refuses on a column that is never null",
            foreign_key_text(relationship, from, to),
            dialect.display_name()
        )
    })
    .collect()
}

/// Whether the dialect takes everything a diagram may hold, so no copy of it is needed.
pub(super) fn refuses_nothing(sql: &dyn SqlDialect) -> bool {
    sql.takes_set_null_on_required_columns()
        && sql.takes_enums_without_values()
        && sql.creates_tables_without_columns()
        && !sql.counts_one_column()
}

/// Everything the table's SQL has otherwise than the diagram, one text each.
pub(super) fn refused_texts(
    table: &Table,
    document: &Diagram,
    sql: &dyn SqlDialect,
) -> Vec<String> {
    if refuses_nothing(sql) {
        return Vec::new();
    }
    let schema = &document.schema;
    let dialect = document.dialect;
    if is_refused_table(table, sql) {
        return vec![refused_table_text(table, dialect)];
    }
    let mut texts: Vec<String> = table
        .columns
        .iter()
        .filter(|column| is_refused_enum(column, &schema.enums, sql))
        .map(|column| refused_enum_text(column, dialect))
        .collect();
    texts.extend(refused_counter_texts(table, dialect, sql));
    for relationship in &schema.relationships {
        if relationship.from.table_id != table.id
            || relationship.kind == RelationshipKind::ManyToMany
        {
            continue;
        }
        let to = schema
            .tables
            .iter()
            .find(|to| to.id == relationship.to.table_id);
        if let Some(to) = to {
            texts.extend(refused_action_texts(relationship, table, to, dialect, sql));
        }
    }
    texts
}

/// The diagram as its database takes it.
pub(super) fn document_without_refused(document: &Diagram, sql: &dyn SqlDialect) -> Diagram {
    let mut taken = document.clone();
    for table in &mut taken.schema.tables {
        let refused_positions = refused_counters(table, sql);
        for (position, column) in table.columns.iter_mut().enumerate() {
            column.auto_increment = counts(column, sql) && !refused_positions.contains(&position);
        }
        for column in &mut table.columns {
            if is_refused_enum(column, &document.schema.enums, sql) {
                // A text of any value, which may have a key and a default.
                column.column_type = ColumnType::Named {
                    name: "varchar".to_owned(),
                    params: vec![TypeParameter::Number(255.0)],
                    array_dims: 0,
                    values: None,
                };
            }
        }
    }
    for relationship in &mut taken.schema.relationships {
        // From the document, whose columns still count.
        let from = document
            .schema
            .tables
            .iter()
            .find(|table| table.id == relationship.from.table_id);
        let refused = from.map_or_else(RefusedActions::default, |from| {
            refused_actions(relationship, from, sql)
        });
        if refused.on_delete {
            relationship.on_delete = None;
        }
        if refused.on_update {
            relationship.on_update = None;
        }
    }
    taken
}
