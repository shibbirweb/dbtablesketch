//! The diagram document, ported from `packages/core-protocol/src/model.ts`. Field names are the
//! file format's (snake case), so serde reads and writes them as they are.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

pub type Id = String;
pub type Color = String;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Dialect {
    Mysql,
    Mariadb,
    Postgresql,
    Sqlserver,
    Sqlite,
}

impl Dialect {
    pub fn name(self) -> &'static str {
        match self {
            Dialect::Mysql => "mysql",
            Dialect::Mariadb => "mariadb",
            Dialect::Postgresql => "postgresql",
            Dialect::Sqlserver => "sqlserver",
            Dialect::Sqlite => "sqlite",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Diagram {
    pub format: String,
    pub format_version: u32,
    pub id: Id,
    pub name: String,
    pub description: String,
    pub dialect: Dialect,
    pub settings: Settings,
    pub schema: SchemaSection,
    pub layout: Layout,
    pub meta: Meta,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RelationshipStyle {
    Labels,
    CrowsFoot,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Settings {
    pub default_table_color: Color,
    pub default_column_type: ColumnType,
    pub comments_collapsed: bool,
    pub autosave_seconds: Option<f64>,
    pub relationship_style: RelationshipStyle,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Meta {
    pub created_at: String,
    pub updated_at: String,
    pub app_version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchemaSection {
    pub schemas: Vec<Schema>,
    pub enums: Vec<Enum>,
    pub tables: Vec<Table>,
    pub relationships: Vec<Relationship>,
    pub groups: Vec<Group>,
    pub notes: Vec<Note>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Schema {
    pub id: Id,
    pub name: String,
    pub comment: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnumValue {
    pub name: String,
    pub comment: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Enum {
    pub id: Id,
    pub schema_id: Option<Id>,
    pub name: String,
    pub values: Vec<EnumValue>,
    pub comment: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Table {
    pub id: Id,
    pub schema_id: Option<Id>,
    pub name: String,
    pub alias: Option<String>,
    pub comment: String,
    pub color: Option<Color>,
    pub group_id: Option<Id>,
    pub columns: Vec<Column>,
    pub indexes: Vec<Index>,
    pub checks: Vec<Check>,
    pub records: Option<Records>,
}

/// A number or a word in a type's params, `varchar(120)` or `datetime(fsp)`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum TypeParam {
    Number(f64),
    Text(String),
}

/// A type from the dialect's catalog (or a custom name), or a named enum.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ColumnType {
    NamedEnum {
        enum_id: Id,
        array_dims: u32,
    },
    Named {
        name: String,
        params: Vec<TypeParam>,
        array_dims: u32,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        values: Option<Vec<String>>,
    },
}

impl ColumnType {
    pub fn array_dims(&self) -> u32 {
        match self {
            ColumnType::NamedEnum { array_dims, .. } | ColumnType::Named { array_dims, .. } => {
                *array_dims
            }
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Default {
    String { value: String },
    Number { value: f64 },
    Boolean { value: bool },
    Null,
    Expression { value: String },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Identity {
    pub seed: f64,
    pub increment: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Column {
    pub id: Id,
    pub name: String,
    #[serde(rename = "type")]
    pub column_type: ColumnType,
    pub nullable: bool,
    pub primary_key: bool,
    pub unique: bool,
    pub auto_increment: bool,
    pub identity: Option<Identity>,
    pub unsigned: bool,
    pub default: Option<Default>,
    pub checks: Vec<Check>,
    pub comment: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SortOrder {
    Asc,
    Desc,
}

/// One part of an index: a column (with a MySQL prefix length) or an expression.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum IndexPart {
    Column {
        column_id: Id,
        order: SortOrder,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        length: Option<f64>,
    },
    Expression {
        expression: String,
        order: SortOrder,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum IndexKind {
    Index,
    Unique,
    Primary,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Index {
    pub id: Id,
    pub name: Option<String>,
    pub kind: IndexKind,
    pub method: Option<String>,
    pub parts: Vec<IndexPart>,
    pub comment: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Check {
    pub id: Id,
    pub name: Option<String>,
    pub expression: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(untagged)]
pub enum RecordValue {
    Null,
    Boolean(bool),
    Number(f64),
    Text(String),
    Expression { expression: String },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Records {
    pub columns: Vec<Id>,
    pub rows: Vec<Vec<RecordValue>>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RelationshipKind {
    ManyToOne,
    OneToOne,
    ManyToMany,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ReferentialAction {
    Cascade,
    Restrict,
    SetNull,
    SetDefault,
    NoAction,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RelationshipEnd {
    pub table_id: Id,
    pub column_ids: Vec<Id>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Relationship {
    pub id: Id,
    pub name: Option<String>,
    pub kind: RelationshipKind,
    pub from: RelationshipEnd,
    pub to: RelationshipEnd,
    pub from_optional: bool,
    pub to_optional: bool,
    pub on_delete: Option<ReferentialAction>,
    pub on_update: Option<ReferentialAction>,
    pub color: Option<Color>,
    pub comment: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Group {
    pub id: Id,
    pub name: String,
    pub color: Option<Color>,
    pub comment: String,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FontSize {
    S,
    M,
    L,
    Xl,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Note {
    pub id: Id,
    pub name: Option<String>,
    pub content: String,
    pub color: String,
    pub font_size: FontSize,
    pub group_id: Option<Id>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TableLayout {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub collapsed: bool,
    pub locked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GroupLayout {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub collapsed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NoteLayout {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Bend {
    pub dx: f64,
    pub dy: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RouteSide {
    Left,
    Right,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RelationshipRoute {
    pub from_side: RouteSide,
    pub to_side: RouteSide,
    pub vertical_xs: Vec<f64>,
    pub horizontal_ys: Vec<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RelationshipLayout {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bend: Option<Bend>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub route: Option<RelationshipRoute>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub flow_reversed: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Layout {
    pub tables: BTreeMap<Id, TableLayout>,
    pub groups: BTreeMap<Id, GroupLayout>,
    pub notes: BTreeMap<Id, NoteLayout>,
    pub relationships: BTreeMap<Id, RelationshipLayout>,
}
