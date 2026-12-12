//! Relationships between tables.

use serde::{Deserialize, Serialize};

use super::{Color, Id};

/// How many rows of each end a relationship links.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum RelationshipKind {
    /// Many `from` rows to one `to` row.
    ManyToOne,
    /// One row to one row.
    OneToOne,
    /// Many rows to many rows.
    ManyToMany,
}

/// What happens to referencing rows when the referenced row is deleted or updated.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum ReferentialAction {
    /// `CASCADE`.
    Cascade,
    /// `RESTRICT`.
    Restrict,
    /// `SET NULL`.
    SetNull,
    /// `SET DEFAULT`.
    SetDefault,
    /// `NO ACTION`.
    NoAction,
}

/// One end of a relationship: a table and its columns.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RelationshipEnd {
    /// The table's id.
    pub table_id: Id,
    /// The ids of the columns, in order.
    pub column_ids: Vec<Id>,
}

/// A relationship (foreign key) between two tables.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Relationship {
    /// The relationship's id.
    pub id: Id,
    /// The constraint's name, or `None` for a generated one.
    #[serde(deserialize_with = "Option::deserialize")]
    pub name: Option<String>,
    /// How many rows of each end it links.
    pub kind: RelationshipKind,
    /// The referencing end (the foreign key).
    pub from: RelationshipEnd,
    /// The referenced end.
    pub to: RelationshipEnd,
    /// Whether the `from` end may have no row.
    pub from_optional: bool,
    /// Whether the `to` end may have no row.
    pub to_optional: bool,
    /// The action on delete, if any.
    #[serde(deserialize_with = "Option::deserialize")]
    pub on_delete: Option<ReferentialAction>,
    /// The action on update, if any.
    #[serde(deserialize_with = "Option::deserialize")]
    pub on_update: Option<ReferentialAction>,
    /// The line color, or `None` for the default.
    #[serde(deserialize_with = "Option::deserialize")]
    pub color: Option<Color>,
    /// A free text comment.
    pub comment: String,
}
