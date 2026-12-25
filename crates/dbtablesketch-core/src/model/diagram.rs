//! The document itself, its settings and the schema section's top-level objects.

use serde::{Deserialize, Serialize};

use super::{ColumnType, Group, Id, Layout, Note, Relationship, Table};

/// The database a diagram is designed for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum Dialect {
    /// MySQL.
    Mysql,
    /// MariaDB.
    Mariadb,
    /// PostgreSQL.
    Postgresql,
    /// SQL Server.
    Sqlserver,
    /// SQLite.
    Sqlite,
}

impl Dialect {
    /// Every dialect, in the order the protocol lists them.
    pub const ALL: [Self; 5] = [
        Self::Mysql,
        Self::Mariadb,
        Self::Postgresql,
        Self::Sqlserver,
        Self::Sqlite,
    ];

    /// The dialect's name in messages, such as `PostgreSQL`.
    pub fn display_name(self) -> &'static str {
        match self {
            Self::Mysql => "MySQL",
            Self::Mariadb => "MariaDB",
            Self::Postgresql => "PostgreSQL",
            Self::Sqlserver => "SQL Server",
            Self::Sqlite => "SQLite",
        }
    }
}

/// A whole diagram file: the schema, its layout on the canvas and the file's metadata.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Diagram {
    /// Always `dbtablesketch` (`file_format::FORMAT_NAME`).
    #[cfg_attr(feature = "typescript", ts(type = "\"dbtablesketch\""))]
    pub format: String,
    /// The file format version the document follows.
    pub format_version: u32,
    /// The diagram's id.
    pub id: Id,
    /// The diagram's name.
    pub name: String,
    /// A free text description.
    pub description: String,
    /// The database the diagram is designed for.
    pub dialect: Dialect,
    /// Diagram-wide settings.
    pub settings: Settings,
    /// The database objects.
    pub schema: SchemaSection,
    /// Positions and sizes on the canvas.
    pub layout: Layout,
    /// The code mode text as the person wrote it, comments and formatting included; null until
    /// the diagram is first edited as code (CM-03.7). The schema stays the source of truth.
    pub dbml_text: Option<String>,
    /// When the file was created and saved, and by which app version.
    pub meta: Meta,
}

/// How relationship lines show their cardinality.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum RelationshipStyle {
    /// Text labels such as `1` and `*` at the line ends.
    Labels,
    /// Crow's foot markers at the line ends.
    CrowsFoot,
}

/// Where code mode writes a relationship (CM-13).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum CodeRelationships {
    /// As a `Ref` of its own.
    #[default]
    Separate,
    /// As a `ref` setting of its column, when that can say all of it.
    InColumn,
}

impl CodeRelationships {
    /// The other of the two places.
    #[must_use]
    pub fn other(self) -> Self {
        match self {
            Self::Separate => Self::InColumn,
            Self::InColumn => Self::Separate,
        }
    }
}

/// Diagram-wide settings.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Settings {
    /// The color new tables get: a hex color, or `auto` for one picked per table.
    pub default_table_color: String,
    /// The type new columns get.
    pub default_column_type: ColumnType,
    /// Whether comments start collapsed.
    pub comments_collapsed: bool,
    /// Seconds between automatic saves, or `None` when autosave is off.
    #[serde(deserialize_with = "Option::deserialize")]
    pub autosave_seconds: Option<f64>,
    /// How relationship lines show their cardinality.
    pub relationship_style: RelationshipStyle,
    /// Where code mode writes a relationship.
    pub code_relationships: CodeRelationships,
}

/// When the file was created and saved, and by which app version.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Meta {
    /// An RFC 3339 date and time.
    pub created_at: String,
    /// An RFC 3339 date and time.
    pub updated_at: String,
    /// The version of the app that saved the file.
    pub app_version: String,
}

/// The database objects of a diagram.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SchemaSection {
    /// Database schemas (namespaces) tables and enums can belong to.
    pub schemas: Vec<Schema>,
    /// Named enum types.
    pub enums: Vec<Enum>,
    /// Tables.
    pub tables: Vec<Table>,
    /// Relationships between tables.
    pub relationships: Vec<Relationship>,
    /// Groups of tables and notes.
    pub groups: Vec<Group>,
    /// Sticky notes.
    pub notes: Vec<Note>,
}

/// A database schema (namespace) such as `public`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Schema {
    /// The schema's id.
    pub id: Id,
    /// The schema's name.
    pub name: String,
    /// A free text comment.
    pub comment: String,
}

/// One value of a named enum type.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct EnumValue {
    /// The value.
    pub name: String,
    /// A free text comment.
    pub comment: String,
}

/// A named enum type that columns can use.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Enum {
    /// The enum's id.
    pub id: Id,
    /// The schema it belongs to, if any.
    #[serde(deserialize_with = "Option::deserialize")]
    pub schema_id: Option<Id>,
    /// The enum's name.
    pub name: String,
    /// Its values, in order.
    pub values: Vec<EnumValue>,
    /// A free text comment.
    pub comment: String,
}
