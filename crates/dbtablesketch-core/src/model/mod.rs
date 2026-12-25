//! The diagram document (`docs/plans/06-data-model.md`), as `packages/core-protocol/src/model.ts`
//! defines it. Field names are the file format's (snake case), so serde reads and writes them as
//! they are, and every object refuses keys the JSON Schema does not allow
//! (`packages/file-format/schema/dbtablesketch.schema.json`).
//!
//! Fields are declared in the schema's key order, which is the order the file is written in.

mod diagram;
mod group;
mod layout;
mod note;
mod relationship;
mod table;

pub use diagram::{
    CodeRelationships, Diagram, Dialect, Enum, EnumValue, Meta, RelationshipStyle, Schema,
    SchemaSection, Settings,
};
pub use group::Group;
pub use layout::{
    Bend, GroupLayout, Layout, NoteLayout, RelationshipLayout, RelationshipRoute, RouteSide,
    TableLayout,
};
pub use note::{FontSize, Note, NoteColor};
pub use relationship::{ReferentialAction, Relationship, RelationshipEnd, RelationshipKind};
pub use table::{
    Check, Column, ColumnDefault, ColumnType, Identity, Index, IndexKind, IndexPart, RecordValue,
    Records, SortOrder, Table, TypeParameter,
};

/// A UUIDv7 string (`06-data-model.md`, IDs).
pub type Id = String;

/// A CSS hex color such as `#3b82f6`.
pub type Color = String;
