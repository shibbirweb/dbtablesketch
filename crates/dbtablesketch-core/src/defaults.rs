//! Defaults for new diagrams (`defaults.ts` in the TypeScript core; `06-data-model.md`).

use std::collections::BTreeMap;

use serde_json::{Map, Value};

use crate::file_format::{CURRENT_FORMAT_VERSION, FORMAT_NAME};
use crate::model::{
    ColumnType, Diagram, Dialect, Id, Layout, Meta, RelationshipStyle, SchemaSection, Settings,
};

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
        autosave_seconds: None,
        // Crow's foot, as the design preview draws every line (owner, 2026-12-02).
        relationship_style: RelationshipStyle::CrowsFoot,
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
        meta: Meta {
            created_at: input.now.clone(),
            updated_at: input.now,
            app_version: input.app_version,
        },
    })
}
