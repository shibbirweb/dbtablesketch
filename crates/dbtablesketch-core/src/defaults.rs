//! Defaults for new diagrams (`defaults.ts` in the TypeScript core; `06-data-model.md`).

use std::collections::BTreeMap;

use serde_json::{Map, Value};

use crate::field_checks::{
    NEW_COLUMN_FIELD_CHECKS, NEW_TABLE_FIELD_CHECKS, check_fields, is_non_empty_text, with_fields,
};
use crate::file_format::{CURRENT_FORMAT_VERSION, FORMAT_NAME};
use crate::model::{
    CodeRelationships, Column, ColumnType, Diagram, Dialect, Id, Layout, Meta, RelationshipStyle,
    SchemaSection, Settings, Table,
};
use crate::protocol::{CoreFailure, ErrorCode};

/// A table's width without a layout entry, and a new table's width.
pub const DEFAULT_TABLE_WIDTH: f64 = 240.0;

/// `bigint` in its dialect's spelling (CO-18).
pub fn default_column_type(dialect: Dialect) -> ColumnType {
    let name = if dialect == Dialect::Sqlite {
        "integer"
    } else {
        "bigint"
    };
    ColumnType::Named {
        name: name.to_string(),
        params: Vec::new(),
        array_dims: 0,
        values: None,
    }
}

/// A new diagram's settings in a dialect.
pub fn default_settings(dialect: Dialect) -> Settings {
    Settings {
        default_table_color: "auto".to_string(),
        default_column_type: default_column_type(dialect),
        comments_collapsed: false,
        // Autosave on, at least every 20 seconds while editing goes on (DM-03.4).
        autosave_seconds: Some(20.0),
        // Crow's foot, as the design preview draws every line (owner, 2026-12-02).
        relationship_style: RelationshipStyle::CrowsFoot,
        code_relationships: CodeRelationships::Separate,
    }
}

/// What a new diagram is made from.
pub struct NewDiagram<'input> {
    /// The diagram's id.
    pub id: Id,
    /// The diagram's name.
    pub name: String,
    /// The database it is designed for.
    pub dialect: Dialect,
    /// Settings that replace the dialect's defaults, already checked (`SETTINGS_FIELD_CHECKS`).
    pub settings: &'input Map<String, Value>,
    /// The creation time as `meta` stores it.
    pub now: String,
    /// The app version for `meta.app_version`.
    pub app_version: String,
}

/// An empty diagram in the current file format. Fails with the reason when the given settings
/// do not make valid settings (they are checked first, so this does not happen).
pub fn new_diagram(input: NewDiagram<'_>) -> Result<Diagram, String> {
    let mut settings =
        serde_json::to_value(default_settings(input.dialect)).map_err(|error| error.to_string())?;
    if let Value::Object(fields) = &mut settings {
        for (key, value) in input.settings {
            fields.insert(key.clone(), value.clone());
        }
    }
    let settings: Settings = serde_json::from_value(settings).map_err(|error| error.to_string())?;
    Ok(Diagram {
        format: FORMAT_NAME.to_string(),
        format_version: CURRENT_FORMAT_VERSION,
        id: input.id,
        name: input.name,
        description: String::new(),
        dialect: input.dialect,
        settings,
        schema: SchemaSection {
            schemas: Vec::new(),
            enums: Vec::new(),
            tables: Vec::new(),
            relationships: Vec::new(),
            groups: Vec::new(),
            notes: Vec::new(),
        },
        layout: Layout {
            tables: BTreeMap::new(),
            groups: BTreeMap::new(),
            notes: BTreeMap::new(),
            relationships: BTreeMap::new(),
        },
        dbml_text: None,
        meta: Meta {
            created_at: input.now.clone(),
            updated_at: input.now,
            app_version: input.app_version,
        },
    })
}

/// The fields of a new object, or `invalid_op` when they are not an object.
fn require_object<'value>(
    fields: Option<&'value Value>,
    place: &str,
) -> Result<&'value Map<String, Value>, CoreFailure> {
    fields.and_then(Value::as_object).ok_or_else(|| {
        CoreFailure::new(ErrorCode::InvalidOp, format!("{place}: expected an object"))
    })
}

/// Whether the fields carry a non-empty text `id` and a text `name`.
fn has_id_and_name(given: &Map<String, Value>) -> bool {
    given.get("id").is_some_and(is_non_empty_text)
        && given.get("name").is_some_and(Value::is_string)
}

/// A full column from a new column's fields (`buildColumn`); `id` and `name` are required.
/// Without `type` it takes the diagram's default column type (CO-18.2).
pub fn build_column(
    fields: Option<&Value>,
    place: &str,
    default_type: &ColumnType,
) -> Result<Column, CoreFailure> {
    build_column_over(fields, place, &new_column_fields(default_type, place)?)
}

/// A new column's defaults as JSON fields, written once for every column a table builds.
fn new_column_fields(
    default_type: &ColumnType,
    place: &str,
) -> Result<Map<String, Value>, CoreFailure> {
    let base = Column {
        id: String::new(),
        name: String::new(),
        column_type: default_type.clone(),
        nullable: false,
        primary_key: false,
        unique: false,
        auto_increment: false,
        identity: None,
        unsigned: false,
        default: None,
        checks: Vec::new(),
        comment: String::new(),
    };
    match serde_json::to_value(base) {
        Ok(Value::Object(base_fields)) => Ok(base_fields),
        _ => Err(CoreFailure::new(
            ErrorCode::InvalidOp,
            format!("{place}: the fields do not make a valid object"),
        )),
    }
}

/// `build_column` over the defaults [`new_column_fields`] wrote (`with_fields` reads the same
/// fields over the same defaults).
fn build_column_over(
    fields: Option<&Value>,
    place: &str,
    base_fields: &Map<String, Value>,
) -> Result<Column, CoreFailure> {
    let given = require_object(fields, place)?;
    check_fields(
        fields.unwrap_or(&Value::Null),
        &NEW_COLUMN_FIELD_CHECKS,
        place,
    )?;
    if !has_id_and_name(given) {
        return Err(CoreFailure::new(
            ErrorCode::InvalidOp,
            format!("{place}: a new column needs id and name"),
        ));
    }
    let mut combined = base_fields.clone();
    for (key, value) in given {
        combined.insert(key.clone(), value.clone());
    }
    serde_json::from_value(Value::Object(combined)).map_err(|_| {
        CoreFailure::new(
            ErrorCode::InvalidOp,
            format!("{place}: the fields do not make a valid object"),
        )
    })
}

/// A full table from a new table's fields (`buildTable`); its columns get their defaults too.
pub fn build_table(
    fields: Option<&Value>,
    place: &str,
    default_type: &ColumnType,
) -> Result<Table, CoreFailure> {
    let given = require_object(fields, place)?;
    check_fields(
        fields.unwrap_or(&Value::Null),
        &NEW_TABLE_FIELD_CHECKS,
        place,
    )?;
    if !has_id_and_name(given) {
        return Err(CoreFailure::new(
            ErrorCode::InvalidOp,
            format!("{place}: a new table needs id and name"),
        ));
    }
    let no_columns = Vec::new();
    let column_fields = new_column_fields(default_type, place)?;
    let columns = given
        .get("columns")
        .and_then(Value::as_array)
        .unwrap_or(&no_columns)
        .iter()
        .enumerate()
        .map(|(position, column)| {
            // The column's place is written only for its failure: a large paste has tens of
            // thousands of columns, and building one is deterministic.
            build_column_over(Some(column), "", &column_fields).or_else(|_| {
                build_column_over(
                    Some(column),
                    &format!("{place}, column {position}"),
                    &column_fields,
                )
            })
        })
        .collect::<Result<Vec<_>, _>>()?;
    // Every field but the columns, which are built above (a copy of them would be thrown away).
    let table_fields: Map<String, Value> = given
        .iter()
        .filter(|(key, _)| key.as_str() != "columns")
        .map(|(key, value)| (key.clone(), value.clone()))
        .collect();
    let base = Table {
        id: String::new(),
        schema_id: None,
        name: String::new(),
        alias: None,
        comment: String::new(),
        color: None,
        group_id: None,
        columns: Vec::new(),
        indexes: Vec::new(),
        checks: Vec::new(),
        records: None,
    };
    let mut table = with_fields(&base, &table_fields, place)?;
    table.columns = columns;
    Ok(table)
}

/// Names compare without case and surrounding spaces (`nameKey` in the validation rules).
pub fn name_key(name: &str) -> String {
    name.trim().to_lowercase()
}
