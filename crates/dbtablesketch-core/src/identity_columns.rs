//! Identity columns (CO-07; `identity-columns.ts` in the TypeScript core): SQL Server's columns
//! that count by themselves, from a seed and by an increment. Such a column has both
//! `auto_increment` and `identity`; a file may have only one of them, which counts as `(1,1)`.

use serde_json::{Map, Value, json};

use crate::model::{Column, ColumnType, Dialect, Identity, Table, TypeParameter};
use crate::protocol::{CoreFailure, ErrorCode};
use crate::type_catalog::{TypeAttribute, find_catalog_type};

/// The identity of a column that is given none.
pub const DEFAULT_IDENTITY: Identity = Identity {
    seed: 1.0,
    increment: 1.0,
};

/// Whether the dialect's counting columns are identity columns with a seed and an increment.
pub fn has_identity_columns(dialect: Dialect) -> bool {
    dialect == Dialect::Sqlserver
}

/// Whether a column of this SQL Server type can be an identity column: the types the catalog marks,
/// a decimal only without decimals (CO-07.1).
pub fn can_be_identity(column_type: &ColumnType) -> bool {
    let ColumnType::Named {
        name,
        params,
        array_dims: 0,
        ..
    } = column_type
    else {
        return false;
    };
    let has_no_decimals = params
        .get(1)
        .is_none_or(|scale| *scale == TypeParameter::Number(0.0));
    has_no_decimals
        && find_catalog_type(Dialect::Sqlserver, name)
            .is_some_and(|found| found.is_supported(TypeAttribute::Identity))
}

/// Whether a SQL Server column is an identity column by either of its two fields.
pub fn is_identity_column(column: &Column) -> bool {
    column.auto_increment || column.identity.is_some()
}

/// The seed and increment the canvas shows for a SQL Server identity column (CO-07.3).
pub fn shown_identity(column: &Column, dialect: Dialect) -> Option<Identity> {
    (has_identity_columns(dialect) && is_identity_column(column))
        .then(|| column.identity.clone().unwrap_or(DEFAULT_IDENTITY))
}

/// The table's identity columns that the database takes as such, by their types.
pub fn identity_columns(table: &Table) -> impl Iterator<Item = &Column> {
    let columns = table.columns.iter();
    columns.filter(|column| is_identity_column(column) && can_be_identity(&column.column_type))
}

/// Turns the identity on, keeping the seed and increment there are, or off: both fields together.
pub fn set_identity(column: &mut Column, is_on: bool) {
    column.auto_increment = is_on;
    if is_on {
        column.identity.get_or_insert(DEFAULT_IDENTITY);
    } else {
        column.identity = None;
    }
}

/// Fills in the field a new column of a table was given without the other.
pub fn complete_identity(column: &mut Column, dialect: Dialect) {
    if has_identity_columns(dialect) && is_identity_column(column) {
        set_identity(column, true);
    }
}

/// Fails with `conflict` when the column cannot be made its table's identity column: its type does
/// not count, or the table has one already (CO-07.4). Files opened with two keep them, and
/// validation reports it.
fn require_identity_allowed(table: &Table, column: &Column) -> Result<(), CoreFailure> {
    let refused = |message: String, column_id: &str| {
        CoreFailure::with_details(
            ErrorCode::Conflict,
            message,
            Map::from_iter([
                ("id".to_string(), json!(table.id)),
                ("column_id".to_string(), json!(column_id)),
            ]),
        )
    };
    if !can_be_identity(&column.column_type) {
        let message = format!(
            "Column {} cannot be an identity column; its type must be a whole number",
            column.name
        );
        return Err(refused(message, &column.id));
    }
    match identity_columns(table).find(|other| other.id != column.id) {
        Some(existing) => Err(refused(
            format!(
                "Table {} already has an identity column ({}); a table can have only one",
                table.name, existing.name
            ),
            &existing.id,
        )),
        None => Ok(()),
    }
}

/// Keeps the two fields of a column in step after `column.add`, whose `table` does not have it yet.
pub fn settle_new_identity(
    table: &Table,
    column: &mut Column,
    dialect: Dialect,
) -> Result<(), CoreFailure> {
    if has_identity_columns(dialect) && is_identity_column(column) {
        require_identity_allowed(table, column)?;
        set_identity(column, true);
    }
    Ok(())
}

/// Keeps the two fields of a column in step after `column.update`, whichever of them `fields` sets;
/// `auto_increment` decides when it sets both. A new type that cannot count turns the identity off.
pub fn settle_updated_identity(
    table: &Table,
    before: &Column,
    updated: &mut Column,
    fields: Option<&Value>,
    dialect: Dialect,
) -> Result<(), CoreFailure> {
    if !has_identity_columns(dialect) {
        return Ok(());
    }
    let field = |name: &str| fields.and_then(|fields| fields.get(name));
    let requested = field("auto_increment")
        .and_then(Value::as_bool)
        .or_else(|| field("identity").map(|identity| !identity.is_null()));
    let has_new_type = updated.column_type != before.column_type;
    if requested.is_none() && !has_new_type {
        return Ok(());
    }
    let was_identity = is_identity_column(before);
    let mut is_on = requested.unwrap_or(was_identity);
    if is_on && requested.is_none() {
        is_on = can_be_identity(&updated.column_type);
    } else if is_on && (has_new_type || !was_identity) {
        require_identity_allowed(table, updated)?;
    }
    set_identity(updated, is_on);
    Ok(())
}
