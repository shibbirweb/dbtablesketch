//! Tables and what they hold: columns, indexes, checks and records.

use serde::{Deserialize, Serialize};

use super::{Color, Id};

/// A table with its columns, indexes, checks and sample records.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Table {
    /// The table's id.
    pub id: Id,
    /// The schema it belongs to, if any.
    #[serde(deserialize_with = "Option::deserialize")]
    pub schema_id: Option<Id>,
    /// The table's name.
    pub name: String,
    /// A short alias, if any.
    #[serde(deserialize_with = "Option::deserialize")]
    pub alias: Option<String>,
    /// A free text comment.
    pub comment: String,
    /// The header color, or `None` for the diagram's default.
    #[serde(deserialize_with = "Option::deserialize")]
    pub color: Option<Color>,
    /// The group the table is in, if any.
    #[serde(deserialize_with = "Option::deserialize")]
    pub group_id: Option<Id>,
    /// Columns, in order.
    pub columns: Vec<Column>,
    /// Indexes.
    pub indexes: Vec<Index>,
    /// Table-level check constraints.
    pub checks: Vec<Check>,
    /// Sample rows, if any.
    #[serde(deserialize_with = "Option::deserialize")]
    pub records: Option<Records>,
}

/// A number or a word in a type's params, as in `varchar(120)` or `datetime(fsp)`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(untagged)]
pub enum TypeParameter {
    /// A number such as the `120` of `varchar(120)`.
    Number(f64),
    /// A word such as the `fsp` of `datetime(fsp)`.
    Text(String),
}

/// A column's type: a named enum, or a type from the dialect's catalog (or a custom name).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(untagged, deny_unknown_fields)]
pub enum ColumnType {
    /// A named enum of the diagram.
    NamedEnum {
        /// The enum's id.
        enum_id: Id,
        /// Array dimensions, 0 for a plain value.
        array_dims: u32,
    },
    /// A type from the dialect's catalog, or a custom name.
    Named {
        /// The type's name, such as `varchar`.
        name: String,
        /// The type's params, such as `[120]`.
        params: Vec<TypeParameter>,
        /// Array dimensions, 0 for a plain value.
        array_dims: u32,
        /// The values of an inline enum or set type, left out for other types.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(feature = "typescript", ts(optional))]
        values: Option<Vec<String>>,
    },
}

/// A column's default value.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum ColumnDefault {
    /// A string literal.
    String {
        /// The text.
        value: String,
    },
    /// A number literal.
    Number {
        /// The number.
        value: f64,
    },
    /// A boolean literal.
    Boolean {
        /// The boolean.
        value: bool,
    },
    /// `NULL`.
    Null,
    /// An SQL expression such as `now()`.
    Expression {
        /// The expression's text.
        value: String,
    },
}

/// An identity column's seed and increment.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Identity {
    /// The first value.
    pub seed: f64,
    /// The step between values.
    pub increment: f64,
}

/// A table column.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Column {
    /// The column's id.
    pub id: Id,
    /// The column's name.
    pub name: String,
    /// The column's type.
    #[serde(rename = "type")]
    pub column_type: ColumnType,
    /// Whether the column accepts `NULL`.
    pub nullable: bool,
    /// Whether the column is (part of) the primary key.
    pub primary_key: bool,
    /// Whether the column's values are unique.
    pub unique: bool,
    /// Whether the column counts up by itself.
    pub auto_increment: bool,
    /// The identity's seed and increment, if any.
    #[serde(deserialize_with = "Option::deserialize")]
    pub identity: Option<Identity>,
    /// Whether a number column is unsigned.
    pub unsigned: bool,
    /// The default value, if any.
    #[serde(deserialize_with = "Option::deserialize")]
    pub default: Option<ColumnDefault>,
    /// Column-level check constraints.
    pub checks: Vec<Check>,
    /// A free text comment.
    pub comment: String,
}

/// The sort order of an index part.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum SortOrder {
    /// Ascending.
    Asc,
    /// Descending.
    Desc,
}

/// One part of an index: a column or an expression.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(untagged, deny_unknown_fields)]
pub enum IndexPart {
    /// A column.
    Column {
        /// The column's id.
        column_id: Id,
        /// The sort order.
        order: SortOrder,
        /// A MySQL prefix length: the first characters (bytes for binary types) the index reads.
        /// Left out when the whole value is indexed; PostgreSQL has none and leaves it out on
        /// export.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        #[cfg_attr(feature = "typescript", ts(optional))]
        length: Option<f64>,
    },
    /// An expression.
    Expression {
        /// The expression's text.
        expression: String,
        /// The sort order.
        order: SortOrder,
    },
}

/// What an index enforces.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum IndexKind {
    /// A plain index.
    Index,
    /// A unique index.
    Unique,
    /// The primary key.
    Primary,
}

/// A table index.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Index {
    /// The index's id.
    pub id: Id,
    /// The index's name, or `None` for a generated one.
    #[serde(deserialize_with = "Option::deserialize")]
    pub name: Option<String>,
    /// What the index enforces.
    pub kind: IndexKind,
    /// The index method such as `btree`, if any.
    #[serde(deserialize_with = "Option::deserialize")]
    pub method: Option<String>,
    /// The columns and expressions, in order.
    pub parts: Vec<IndexPart>,
    /// A free text comment.
    pub comment: String,
}

/// A check constraint.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Check {
    /// The check's id.
    pub id: Id,
    /// The constraint's name, or `None` for a generated one.
    #[serde(deserialize_with = "Option::deserialize")]
    pub name: Option<String>,
    /// The SQL expression.
    pub expression: String,
}

/// One cell of a sample record.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(untagged, deny_unknown_fields)]
pub enum RecordValue {
    /// `NULL`.
    Null,
    /// A boolean.
    Boolean(bool),
    /// A number.
    Number(f64),
    /// A string.
    Text(String),
    /// An SQL expression such as `now()`.
    Expression {
        /// The expression's text.
        expression: String,
    },
}

/// Sample rows of a table.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Records {
    /// The ids of the columns the rows fill, in order.
    pub columns: Vec<Id>,
    /// The rows, one value per column.
    pub rows: Vec<Vec<RecordValue>>,
}
