//! Render data: what the canvas and the image export draw (`09-core-interface.md`, Viewing;
//! `render-data.ts` in the TypeScript core). Three levels of detail, chosen by the UI: `full`
//! (every column and the indexes), `keys` (primary and foreign key columns) and `compact` (name
//! and color). `h` is always the table's full height, so a table keeps its place and size when
//! the level changes; the canvas draws its own rows. The shapes are the `render.ts` types of
//! `packages/core-protocol`, field for field.

mod object_render;
mod render_context;
mod render_scope;

use serde::{Deserialize, Serialize};

use crate::model::{
    Bend, Color, ColumnDefault, FontSize, Id, Identity, IndexKind, NoteColor, RelationshipKind,
    RelationshipRoute,
};

pub use object_render::{relationship_render, table_render};
pub use render_context::{RenderContext, format_column_type};
pub use render_scope::{AllObjects, Rect, Scope, every_object_id, objects_in_rect, render_objects};

/// Level of detail, chosen by the UI (`11-ui-architecture.md` owns the zoom cut-offs).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum Detail {
    /// Every column and the indexes.
    Full,
    /// The primary and foreign key columns.
    Keys,
    /// Name and color only.
    Compact,
}

/// The levels of detail in the order messages name them.
pub const DETAILS: [&str; 3] = ["full", "keys", "compact"];

/// One column as the canvas draws it (`ColumnRender`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ColumnRender {
    /// The column's id.
    pub id: Id,
    /// The column's name.
    pub name: String,
    /// The type as the canvas shows it.
    #[serde(rename = "type")]
    pub column_type: String,
    /// Its own flag or a part of a primary index.
    pub primary_key: bool,
    /// A `from` column of any relationship.
    pub foreign_key: bool,
    /// Its own unique flag.
    pub unique: bool,
    /// The column alone makes a plain index (IX-01).
    pub indexed: bool,
    /// Whether it may be null.
    pub nullable: bool,
    /// Whether it has a comment.
    pub has_comment: bool,
    /// The comment text; empty for none.
    pub comment: String,
    /// An enum or set column's values; `None` for any other type.
    pub enum_values: Option<Vec<String>>,
    /// Whether the column counts up by itself.
    pub auto_increment: bool,
    /// An identity column's seed and increment on SQL Server (CO-07.3); the key is left out for
    /// every other column.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub identity: Option<Identity>,
    /// The default value, if any.
    pub default: Option<ColumnDefault>,
    /// The expressions of the column's own checks, in order (CO-20.3).
    pub checks: Vec<String>,
}

/// One index as the canvas lists it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct IndexRender {
    /// The index's id.
    pub id: Id,
    /// Its name, or the generated one.
    pub name: String,
    /// What kind of index it is.
    pub kind: IndexKind,
}

/// Table render data at any level; `columns` and `indexes` depend on the level (`TableRender`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct TableRender {
    /// The table's id.
    pub id: Id,
    /// The table's name.
    pub name: String,
    /// The schema shown before the name; `None` in the default schema and in a dialect without
    /// schemas (DB-09.3).
    pub schema_name: Option<String>,
    /// Its color, if any.
    pub color: Option<Color>,
    /// Left edge.
    pub x: f64,
    /// Top edge.
    pub y: f64,
    /// Width.
    pub w: f64,
    /// The full height, at every level.
    pub h: f64,
    /// Whether it is drawn as its header only.
    pub collapsed: bool,
    /// Whether it is locked in place.
    pub locked: bool,
    /// Its number of columns.
    pub column_count: usize,
    /// The number of relationships touching it.
    pub relationship_count: usize,
    /// Whether it has a comment.
    pub has_comment: bool,
    /// The table comment; empty for none.
    pub comment: String,
    /// The table's group, if any.
    pub group_id: Option<Id>,
    /// All columns at `full`, key columns at `keys`, none at `compact`.
    pub columns: Vec<ColumnRender>,
    /// Every index at `full`, none otherwise.
    pub indexes: Vec<IndexRender>,
    /// The far end of a relationship whose table is outside the view rectangle; the key is left
    /// out for other tables, so TypeScript reads it as `stub?: true`.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    #[cfg_attr(feature = "typescript", ts(optional, type = "true"))]
    pub stub: bool,
}

/// One end of a relationship line: the table and the column it uses.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RelationshipEndRender {
    /// The table's id.
    pub table_id: Id,
    /// The first column of the end; left out when the end names none. TypeScript types it as
    /// always present, as `render.ts` did by hand: a relationship end names at least one column
    /// in a valid document (the TypeScript core leaves the key out the same way otherwise).
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "typescript", ts(type = "string"))]
    pub column_id: Option<Id>,
}

/// Relationship render data (`RelationshipRender`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RelationshipRender {
    /// The relationship's id.
    pub id: Id,
    /// Its name, if any.
    pub name: Option<String>,
    /// One to one, many to one or many to many.
    pub relationship_kind: RelationshipKind,
    /// The foreign key end.
    pub from: RelationshipEndRender,
    /// The referenced end.
    pub to: RelationshipEndRender,
    /// Whether the `from` end may be absent.
    pub from_optional: bool,
    /// Whether the `to` end may be absent.
    pub to_optional: bool,
    /// Its color, if any.
    pub color: Option<Color>,
    /// The bend point the line is routed through, if any.
    pub bend: Option<Bend>,
    /// The line shaped by hand, if any.
    pub route: Option<RelationshipRoute>,
    /// The selected line's dashes flow from the referenced column to the foreign key.
    pub flow_reversed: bool,
}

/// Group render data (`GroupRender`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct GroupRender {
    /// The group's id.
    pub id: Id,
    /// The group's name.
    pub name: String,
    /// Its color, if any.
    pub color: Option<Color>,
    /// Left edge.
    pub x: f64,
    /// Top edge.
    pub y: f64,
    /// Width.
    pub w: f64,
    /// Height as drawn.
    pub h: f64,
    /// Whether it is drawn as its header only.
    pub collapsed: bool,
}

/// Note render data (`NoteRender`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct NoteRender {
    /// The note's id.
    pub id: Id,
    /// The note's text.
    pub content: String,
    /// Its palette color name.
    pub color: NoteColor,
    /// The text size.
    pub font_size: FontSize,
    /// Left edge.
    pub x: f64,
    /// Top edge.
    pub y: f64,
    /// Width.
    pub w: f64,
    /// Height.
    pub h: f64,
}

/// Render data of one object, tagged by `kind` (`RenderData`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum RenderData {
    /// A table.
    Table(TableRender),
    /// A relationship.
    Relationship(RelationshipRender),
    /// A group.
    Group(GroupRender),
    /// A note.
    Note(NoteRender),
}
