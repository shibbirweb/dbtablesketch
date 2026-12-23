//! What a diagram may hold and its database refuses (EX-03.5; `refused-by-database.ts`), which would
//! stop every migration after it: the migrations are written from a copy without it, and the
//! table's file says what is different.

use super::column_types::LaravelDialect;
use crate::export::primary_key::primary_key_column_ids;
use crate::model::{
    Column, ColumnType, Diagram, Enum, ReferentialAction, Relationship, Table, TypeParameter,
};

/// The actions of a foreign key that the database refuses.
#[derive(Clone, Copy, Default)]
pub(super) struct RefusedActions {
    pub on_delete: bool,
    pub on_update: bool,
}

/// MySQL takes no `SET NULL` on a column that is never null. Without it the row of the other table
/// cannot be deleted, which is what the action comes to on such a column elsewhere.
pub(super) fn refused_actions(
    relationship: &Relationship,
    from: &Table,
    laravel: &LaravelDialect,
) -> RefusedActions {
    if laravel.takes_set_null_on_required_columns {
        return RefusedActions::default();
    }
    let primary_key = primary_key_column_ids(from);
    let is_required = from.columns.iter().any(|column| {
        relationship.from.column_ids.contains(&column.id)
            && (!column.nullable || column.auto_increment || primary_key.contains(&column.id))
    });
    let is_refused = |action| is_required && action == Some(ReferentialAction::SetNull);
    RefusedActions {
        on_delete: is_refused(relationship.on_delete),
        on_update: is_refused(relationship.on_update),
    }
}

/// Whether the column's type is an enum or a set without values that the database refuses.
pub(super) fn is_refused_enum(column: &Column, enums: &[Enum], laravel: &LaravelDialect) -> bool {
    if laravel.takes_enums_without_values {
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

/// The diagram as its database takes it.
pub(super) fn document_without_refused(document: &Diagram, laravel: &LaravelDialect) -> Diagram {
    let mut taken = document.clone();
    for column in taken
        .schema
        .tables
        .iter_mut()
        .flat_map(|table| &mut table.columns)
    {
        if is_refused_enum(column, &document.schema.enums, laravel) {
            // A text of any value, which may have a key and a default.
            column.column_type = ColumnType::Named {
                name: "varchar".to_owned(),
                params: vec![TypeParameter::Number(255.0)],
                array_dims: 0,
                values: None,
            };
        }
    }
    for relationship in &mut taken.schema.relationships {
        let from = document
            .schema
            .tables
            .iter()
            .find(|table| table.id == relationship.from.table_id);
        let refused = from.map_or_else(RefusedActions::default, |from| {
            refused_actions(relationship, from, laravel)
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
