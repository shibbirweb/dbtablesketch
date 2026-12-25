//! The operations of `apply` as typed payloads (`packages/core-protocol/src/operations.ts`), from
//! which `ts-rs` generates the protocol's `Operation` type (CR-03.13). The operations themselves
//! still read their fields from the JSON map with the TypeScript core's checks and messages; these
//! types only describe the protocol, and a test keeps them honest against real payloads.
//!
//! Field shapes follow `operations.ts`: a new object's fields other than its id (and name, kind or
//! ends where those are required) may be left out and take defaults; an update's `set` carries
//! only the fields that change, so every field is optional there, and a field the model allows to
//! be `null` may be `null` in `set` too (`Option<Option<T>>`, read by `present_value`).

use std::collections::BTreeMap;

use serde::{Deserialize, Deserializer};

use crate::model::{
    Bend, Check, CodeRelationships, ColumnDefault, ColumnType, Dialect, Enum, EnumValue, FontSize,
    Id, Identity, Index, IndexKind, IndexPart, RecordValue, Records, ReferentialAction,
    RelationshipEnd, RelationshipKind, RelationshipRoute, RelationshipStyle, Schema,
};

/// Reads a field that is present as `Some`, even when its value is `null` (`Some(None)`), so a
/// field left out (`None`, from `default`) differs from one set to `null`.
fn present_value<'de, D, T>(deserializer: D) -> Result<Option<T>, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de>,
{
    T::deserialize(deserializer).map(Some)
}

/// One operation of an `apply` batch, tagged by its name in `op`.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(
    feature = "typescript",
    derive(ts_rs::TS),
    ts(export, rename = "Operation")
)]
#[serde(tag = "op")]
pub enum OperationPayload {
    /// `diagram.update`.
    #[serde(rename = "diagram.update")]
    DiagramUpdate(DiagramUpdateOperation),
    /// `settings.update`.
    #[serde(rename = "settings.update")]
    SettingsUpdate(SettingsUpdateOperation),
    /// `dialect.change`.
    #[serde(rename = "dialect.change")]
    DialectChange(DialectChangeOperation),
    /// `document.replace`.
    #[serde(rename = "document.replace")]
    DocumentReplace(DocumentReplaceOperation),
    /// `schema.add`.
    #[serde(rename = "schema.add")]
    SchemaAdd(SchemaAddOperation),
    /// `schema.update`.
    #[serde(rename = "schema.update")]
    SchemaUpdate(SchemaUpdateOperation),
    /// `schema.delete`.
    #[serde(rename = "schema.delete")]
    SchemaDelete(SchemaDeleteOperation),
    /// `enum.add`.
    #[serde(rename = "enum.add")]
    EnumAdd(EnumAddOperation),
    /// `enum.update`.
    #[serde(rename = "enum.update")]
    EnumUpdate(EnumUpdateOperation),
    /// `enum.delete`.
    #[serde(rename = "enum.delete")]
    EnumDelete(EnumDeleteOperation),
    /// `table.add`.
    #[serde(rename = "table.add")]
    TableAdd(TableAddOperation),
    /// `table.update`.
    #[serde(rename = "table.update")]
    TableUpdate(TableUpdateOperation),
    /// `table.delete`.
    #[serde(rename = "table.delete")]
    TableDelete(TableDeleteOperation),
    /// `table.duplicate`.
    #[serde(rename = "table.duplicate")]
    TableDuplicate(TableDuplicateOperation),
    /// `column.add`.
    #[serde(rename = "column.add")]
    ColumnAdd(ColumnAddOperation),
    /// `column.update`.
    #[serde(rename = "column.update")]
    ColumnUpdate(ColumnUpdateOperation),
    /// `column.delete`.
    #[serde(rename = "column.delete")]
    ColumnDelete(ColumnDeleteOperation),
    /// `column.move`.
    #[serde(rename = "column.move")]
    ColumnMove(ColumnMoveOperation),
    /// `index.add`.
    #[serde(rename = "index.add")]
    IndexAdd(IndexAddOperation),
    /// `index.update`.
    #[serde(rename = "index.update")]
    IndexUpdate(IndexUpdateOperation),
    /// `index.delete`.
    #[serde(rename = "index.delete")]
    IndexDelete(IndexDeleteOperation),
    /// `index.move`.
    #[serde(rename = "index.move")]
    IndexMove(IndexMoveOperation),
    /// `check.add`.
    #[serde(rename = "check.add")]
    CheckAdd(CheckAddOperation),
    /// `check.update`.
    #[serde(rename = "check.update")]
    CheckUpdate(CheckUpdateOperation),
    /// `check.delete`.
    #[serde(rename = "check.delete")]
    CheckDelete(CheckDeleteOperation),
    /// `relationship.add`.
    #[serde(rename = "relationship.add")]
    RelationshipAdd(RelationshipAddOperation),
    /// `relationship.update`.
    #[serde(rename = "relationship.update")]
    RelationshipUpdate(RelationshipUpdateOperation),
    /// `relationship.swap`.
    #[serde(rename = "relationship.swap")]
    RelationshipSwap(RelationshipSwapOperation),
    /// `relationship.delete`.
    #[serde(rename = "relationship.delete")]
    RelationshipDelete(RelationshipDeleteOperation),
    /// `group.add`.
    #[serde(rename = "group.add")]
    GroupAdd(GroupAddOperation),
    /// `group.update`.
    #[serde(rename = "group.update")]
    GroupUpdate(GroupUpdateOperation),
    /// `group.delete`.
    #[serde(rename = "group.delete")]
    GroupDelete(GroupDeleteOperation),
    /// `group.set_members`.
    #[serde(rename = "group.set_members")]
    GroupSetMembers(GroupSetMembersOperation),
    /// `group.move`.
    #[serde(rename = "group.move")]
    GroupMove(GroupMoveOperation),
    /// `note.add`.
    #[serde(rename = "note.add")]
    NoteAdd(NoteAddOperation),
    /// `note.update`.
    #[serde(rename = "note.update")]
    NoteUpdate(NoteUpdateOperation),
    /// `note.delete`.
    #[serde(rename = "note.delete")]
    NoteDelete(NoteDeleteOperation),
    /// `records.set`.
    #[serde(rename = "records.set")]
    RecordsSet(RecordsSetOperation),
    /// `records.update_cells`.
    #[serde(rename = "records.update_cells")]
    RecordsUpdateCells(RecordsUpdateCellsOperation),
    /// `layout.move`.
    #[serde(rename = "layout.move")]
    LayoutMove(LayoutMoveOperation),
    /// `layout.resize`.
    #[serde(rename = "layout.resize")]
    LayoutResize(LayoutResizeOperation),
    /// `layout.collapse`.
    #[serde(rename = "layout.collapse")]
    LayoutCollapse(LayoutCollapseOperation),
    /// `layout.bend`.
    #[serde(rename = "layout.bend")]
    LayoutBend(LayoutBendOperation),
    /// `layout.route`.
    #[serde(rename = "layout.route")]
    LayoutRoute(LayoutRouteOperation),
    /// `layout.flow`.
    #[serde(rename = "layout.flow")]
    LayoutFlow(LayoutFlowOperation),
    /// `layout.lock`.
    #[serde(rename = "layout.lock")]
    LayoutLock(LayoutLockOperation),
    /// `objects.delete`.
    #[serde(rename = "objects.delete")]
    ObjectsDelete(ObjectsDeleteOperation),
    /// `objects.recolor`.
    #[serde(rename = "objects.recolor")]
    ObjectsRecolor(ObjectsRecolorOperation),
    /// `objects.paste`.
    #[serde(rename = "objects.paste")]
    ObjectsPaste(ObjectsPasteOperation),
}

/// A point on the canvas, in canvas units.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct Position {
    /// The horizontal position.
    pub x: f64,
    /// The vertical position.
    pub y: f64,
}

// Diagram, settings and dialect.

/// Renames the diagram or changes its description.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DiagramUpdateOperation {
    /// The fields that change.
    pub set: DiagramChanges,
}

/// The diagram fields `diagram.update` changes; each one left out stays as it is.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DiagramChanges {
    /// The diagram's new name.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name: Option<String>,
    /// The diagram's new description.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub description: Option<String>,
}

/// Changes diagram-wide settings.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SettingsUpdateOperation {
    /// The settings that change.
    pub set: SettingsChanges,
}

/// The settings `settings.update` changes; each one left out stays as it is.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SettingsChanges {
    /// The color new tables get: a hex color, or `auto` for one picked per table.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub default_table_color: Option<String>,
    /// The type new columns get.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub default_column_type: Option<ColumnType>,
    /// Whether comments start collapsed.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub comments_collapsed: Option<bool>,
    /// Seconds between automatic saves, or `null` to turn autosave off.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub autosave_seconds: Option<Option<f64>>,
    /// How relationship lines show their cardinality.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub relationship_style: Option<RelationshipStyle>,
    /// Where code mode writes a relationship.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub code_relationships: Option<CodeRelationships>,
}

/// Changes the diagram's dialect.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DialectChangeOperation {
    /// The new dialect.
    pub dialect: Dialect,
}

/// Replaces everything of the open document but its id with another document.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DocumentReplaceOperation {
    /// The other document, as the text of a `.dbts.json` file; an older format version is
    /// upgraded, a newer one is refused.
    pub json: String,
}

// Schemas and enums.

/// Adds a database schema.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SchemaAddOperation {
    /// The new schema, with a client-made id.
    pub schema: Schema,
}

/// Renames a schema or changes its comment.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SchemaUpdateOperation {
    /// The schema's id.
    pub id: Id,
    /// The fields that change.
    pub set: SchemaChanges,
}

/// The schema fields `schema.update` changes; each one left out stays as it is.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SchemaChanges {
    /// The schema's new name.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name: Option<String>,
    /// The new comment.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub comment: Option<String>,
}

/// Deletes a schema.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SchemaDeleteOperation {
    /// The schema's id.
    pub id: Id,
}

/// Adds a named enum type.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct EnumAddOperation {
    /// The new enum, with a client-made id.
    #[serde(rename = "enum")]
    pub named_enum: Enum,
}

/// Changes a named enum type.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct EnumUpdateOperation {
    /// The enum's id.
    pub id: Id,
    /// The fields that change.
    pub set: EnumChanges,
}

/// The enum fields `enum.update` changes; each one left out stays as it is.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct EnumChanges {
    /// The schema it moves to, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub schema_id: Option<Option<Id>>,
    /// The enum's new name.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name: Option<String>,
    /// Its new values, in order.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub values: Option<Vec<EnumValue>>,
    /// The new comment.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub comment: Option<String>,
}

/// Deletes a named enum type.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct EnumDeleteOperation {
    /// The enum's id.
    pub id: Id,
}

// Tables.

/// Adds a table.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct TableAddOperation {
    /// The new table.
    pub table: NewTable,
    /// Where the table goes, or left out for the core to place it.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub position: Option<Position>,
}

/// A new table: a client-made id and a name, and any other field; those left out take defaults.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct NewTable {
    /// The table's id.
    pub id: Id,
    /// The schema it belongs to, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub schema_id: Option<Option<Id>>,
    /// The table's name.
    pub name: String,
    /// A short alias, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub alias: Option<Option<String>>,
    /// A free text comment.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub comment: Option<String>,
    /// The header color, or `null` for the diagram's default.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub color: Option<Option<String>>,
    /// The group the table is in, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub group_id: Option<Option<Id>>,
    /// Sample rows, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub records: Option<Option<Records>>,
    /// Columns, in order.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub columns: Option<Vec<NewColumn>>,
    /// Indexes.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub indexes: Option<Vec<Index>>,
    /// Table-level check constraints.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub checks: Option<Vec<Check>>,
}

/// Changes a table's own fields (its columns, indexes and checks have operations of their own).
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct TableUpdateOperation {
    /// The table's id.
    pub id: Id,
    /// The fields that change.
    pub set: TableChanges,
}

/// The table fields `table.update` changes; each one left out stays as it is.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct TableChanges {
    /// The table's new name.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name: Option<String>,
    /// The new comment.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub comment: Option<String>,
    /// The new header color, or `null` for the diagram's default.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub color: Option<Option<String>>,
    /// The new alias, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub alias: Option<Option<String>>,
    /// The schema it moves to, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub schema_id: Option<Option<Id>>,
}

/// Deletes a table with its relationships and layout entries.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct TableDeleteOperation {
    /// The table's id.
    pub id: Id,
}

/// Copies a table under new ids.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct TableDuplicateOperation {
    /// The id of the table to copy.
    pub id: Id,
    /// The copy's id.
    pub new_id: Id,
    /// The new id of each column, index and check, by the id it copies.
    pub id_map: BTreeMap<Id, Id>,
    /// Where the copy goes, or left out for just right of and below the source.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub position: Option<Position>,
}

// Columns.

/// Adds a column to a table.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ColumnAddOperation {
    /// The table's id.
    pub table_id: Id,
    /// Where the column goes in the table's list, or left out for the end.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub index: Option<u32>,
    /// The new column.
    pub column: NewColumn,
}

/// A new column: a client-made id and a name, and any other field; those left out take defaults.
/// `type` defaults to the diagram's `default_column_type` setting (CO-18.2).
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct NewColumn {
    /// The column's id.
    pub id: Id,
    /// The column's name.
    pub name: String,
    /// The column's type.
    #[serde(default, rename = "type")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub column_type: Option<ColumnType>,
    /// Whether the column accepts `NULL`.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub nullable: Option<bool>,
    /// Whether the column is (part of) the primary key.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub primary_key: Option<bool>,
    /// Whether the column's values are unique.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub unique: Option<bool>,
    /// Whether the column counts up by itself.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub auto_increment: Option<bool>,
    /// The identity's seed and increment, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub identity: Option<Option<Identity>>,
    /// Whether a number column is unsigned.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub unsigned: Option<bool>,
    /// The default value, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub default: Option<Option<ColumnDefault>>,
    /// Column-level check constraints.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub checks: Option<Vec<Check>>,
    /// A free text comment.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub comment: Option<String>,
}

/// Changes a column.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ColumnUpdateOperation {
    /// The column's id.
    pub id: Id,
    /// The fields that change.
    pub set: ColumnChanges,
}

/// The column fields `column.update` changes; each one left out stays as it is.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ColumnChanges {
    /// The column's new name.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name: Option<String>,
    /// The column's new type.
    #[serde(default, rename = "type")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub column_type: Option<ColumnType>,
    /// Whether the column accepts `NULL`.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub nullable: Option<bool>,
    /// Whether the column is (part of) the primary key.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub primary_key: Option<bool>,
    /// Whether the column's values are unique.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub unique: Option<bool>,
    /// Whether the column counts up by itself.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub auto_increment: Option<bool>,
    /// The identity's seed and increment, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub identity: Option<Option<Identity>>,
    /// Whether a number column is unsigned.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub unsigned: Option<bool>,
    /// The default value, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub default: Option<Option<ColumnDefault>>,
    /// Column-level check constraints.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub checks: Option<Vec<Check>>,
    /// The new comment.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub comment: Option<String>,
}

/// Deletes a column.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ColumnDeleteOperation {
    /// The column's id.
    pub id: Id,
}

/// Moves a column to another place in its table.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ColumnMoveOperation {
    /// The column's id.
    pub id: Id,
    /// Its new place in the table's list.
    pub index: u32,
}

// Indexes and checks.

/// Adds an index to a table.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct IndexAddOperation {
    /// The table's id.
    pub table_id: Id,
    /// The new index, with a client-made id.
    pub index: Index,
}

/// Changes an index.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct IndexUpdateOperation {
    /// The index's id.
    pub id: Id,
    /// The fields that change.
    pub set: IndexChanges,
}

/// The index fields `index.update` changes; each one left out stays as it is.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct IndexChanges {
    /// The index's new name, or `null` for a generated one.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name: Option<Option<String>>,
    /// What the index enforces.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub kind: Option<IndexKind>,
    /// The index method such as `btree`, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub method: Option<Option<String>>,
    /// The columns and expressions, in order.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub parts: Option<Vec<IndexPart>>,
    /// The new comment.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub comment: Option<String>,
}

/// Deletes an index.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct IndexDeleteOperation {
    /// The index's id.
    pub id: Id,
}

/// Moves an index to another place in its table.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct IndexMoveOperation {
    /// The index's id.
    pub id: Id,
    /// Its new place in the table's list.
    pub index: u32,
}

/// Adds a check constraint to a table or a column.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct CheckAddOperation {
    /// The id of the table or column it belongs to.
    pub parent_id: Id,
    /// The new check, with a client-made id.
    pub check: Check,
}

/// Changes a check constraint.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct CheckUpdateOperation {
    /// The check's id.
    pub id: Id,
    /// The fields that change.
    pub set: CheckChanges,
}

/// The check fields `check.update` changes; each one left out stays as it is.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct CheckChanges {
    /// The constraint's new name, or `null` for a generated one.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name: Option<Option<String>>,
    /// The new SQL expression.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub expression: Option<String>,
}

/// Deletes a check constraint.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct CheckDeleteOperation {
    /// The check's id.
    pub id: Id,
}

// Relationships.

/// Adds a relationship.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RelationshipAddOperation {
    /// The new relationship.
    pub relationship: NewRelationship,
}

/// A new relationship: a client-made id, its kind and both ends, and any other field; those left
/// out take defaults.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct NewRelationship {
    /// The relationship's id.
    pub id: Id,
    /// The constraint's name, or `null` for a generated one.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name: Option<Option<String>>,
    /// How many rows of each end it links.
    pub kind: RelationshipKind,
    /// The referencing end (the foreign key).
    pub from: RelationshipEnd,
    /// The referenced end.
    pub to: RelationshipEnd,
    /// Whether the `from` end may have no row.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub from_optional: Option<bool>,
    /// Whether the `to` end may have no row.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub to_optional: Option<bool>,
    /// The action on delete, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub on_delete: Option<Option<ReferentialAction>>,
    /// The action on update, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub on_update: Option<Option<ReferentialAction>>,
    /// The line color, or `null` for the default.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub color: Option<Option<String>>,
    /// A free text comment.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub comment: Option<String>,
}

/// Changes a relationship (its ends stay; `relationship.swap` turns them around).
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RelationshipUpdateOperation {
    /// The relationship's id.
    pub id: Id,
    /// The fields that change.
    pub set: RelationshipChanges,
}

/// The relationship fields `relationship.update` changes; each one left out stays as it is.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RelationshipChanges {
    /// How many rows of each end it links.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub kind: Option<RelationshipKind>,
    /// Whether the `from` end may have no row.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub from_optional: Option<bool>,
    /// Whether the `to` end may have no row.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub to_optional: Option<bool>,
    /// The action on delete, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub on_delete: Option<Option<ReferentialAction>>,
    /// The action on update, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub on_update: Option<Option<ReferentialAction>>,
    /// The constraint's new name, or `null` for a generated one.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name: Option<Option<String>>,
    /// The new line color, or `null` for the default.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub color: Option<Option<String>>,
    /// The new comment.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub comment: Option<String>,
}

/// Turns a relationship's ends around.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RelationshipSwapOperation {
    /// The relationship's id.
    pub id: Id,
}

/// Deletes a relationship.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RelationshipDeleteOperation {
    /// The relationship's id.
    pub id: Id,
}

// Groups.

/// Adds a group around tables and notes.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct GroupAddOperation {
    /// The new group.
    pub group: NewGroup,
    /// The ids of the tables and notes it holds.
    pub member_ids: Vec<Id>,
}

/// A new group: a client-made id and a name, and any other field; those left out take defaults.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct NewGroup {
    /// The group's id.
    pub id: Id,
    /// The group's name.
    pub name: String,
    /// The group's color, or `null` for the default.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub color: Option<Option<String>>,
    /// A free text comment.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub comment: Option<String>,
}

/// Changes a group.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct GroupUpdateOperation {
    /// The group's id.
    pub id: Id,
    /// The fields that change.
    pub set: GroupChanges,
}

/// The group fields `group.update` changes; each one left out stays as it is.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct GroupChanges {
    /// The group's new name.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name: Option<String>,
    /// The group's new color, or `null` for the default.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub color: Option<Option<String>>,
    /// The new comment.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub comment: Option<String>,
}

/// What deleting a group does with the tables and notes in it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum GroupMembersOnDelete {
    /// The members stay, outside any group.
    KeepMembers,
    /// The members are deleted with the group.
    DeleteMembers,
}

/// Deletes a group.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct GroupDeleteOperation {
    /// The group's id.
    pub id: Id,
    /// Whether its members stay or go with it.
    pub members: GroupMembersOnDelete,
}

/// Sets which tables and notes a group holds.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct GroupSetMembersOperation {
    /// The group's id.
    pub id: Id,
    /// The ids of the tables and notes it holds from now on.
    pub member_ids: Vec<Id>,
}

/// Moves a group to another place in the list of groups (the Tables list's order, GR-10).
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct GroupMoveOperation {
    /// The group's id.
    pub id: Id,
    /// Its new place in the list of groups.
    pub index: u32,
}

// Notes.

/// Adds a sticky note.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct NoteAddOperation {
    /// The new note.
    pub note: NewNote,
    /// Where the note goes, or left out for the core to place it.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub position: Option<Position>,
}

/// A new note: a client-made id, and any other field; those left out take defaults.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct NewNote {
    /// The note's id.
    pub id: Id,
    /// The note's name, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name: Option<Option<String>>,
    /// The note's text.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub content: Option<String>,
    /// The note's palette color.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub color: Option<String>,
    /// The text size.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub font_size: Option<FontSize>,
    /// The group the note is in, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub group_id: Option<Option<Id>>,
}

/// Changes a note.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct NoteUpdateOperation {
    /// The note's id.
    pub id: Id,
    /// The fields that change.
    pub set: NoteChanges,
}

/// The note fields `note.update` changes; each one left out stays as it is.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct NoteChanges {
    /// The note's new name, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name: Option<Option<String>>,
    /// The note's new text.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub content: Option<String>,
    /// The note's new palette color.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub color: Option<String>,
    /// The new text size.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub font_size: Option<FontSize>,
    /// The group the note moves to, or `null` for none.
    #[serde(default, deserialize_with = "present_value")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub group_id: Option<Option<Id>>,
}

/// Deletes a note.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct NoteDeleteOperation {
    /// The note's id.
    pub id: Id,
}

// Records.

/// Sets a table's sample rows, or removes them with `null`.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RecordsSetOperation {
    /// The table's id.
    pub table_id: Id,
    /// The rows, or `null` for none.
    #[serde(deserialize_with = "Option::deserialize")]
    pub records: Option<Records>,
}

/// Changes cells of a table's sample rows.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RecordsUpdateCellsOperation {
    /// The table's id.
    pub table_id: Id,
    /// The cells that change.
    pub cells: Vec<RecordCellChange>,
}

/// One cell `records.update_cells` changes.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RecordCellChange {
    /// The row's place, from 0.
    pub row: u32,
    /// The column's id.
    pub column_id: Id,
    /// The cell's new value.
    pub value: RecordValue,
}

// Layout.

/// Moves tables, groups and notes on the canvas.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct LayoutMoveOperation {
    /// Each object's new position.
    pub moves: Vec<ObjectMove>,
}

/// Where `layout.move` puts one table, group or note.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ObjectMove {
    /// The object's id.
    pub id: Id,
    /// The new horizontal position.
    pub x: f64,
    /// The new vertical position.
    pub y: f64,
}

/// Sets a table's width, or a group's or note's size.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct LayoutResizeOperation {
    /// The object's id.
    pub id: Id,
    /// The new width.
    pub width: f64,
    /// A group's or note's new height, or left out to keep it; a table has none (its height
    /// comes from its columns).
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub height: Option<f64>,
}

/// Collapses tables or groups, or expands them with false.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct LayoutCollapseOperation {
    /// The objects' ids.
    pub ids: Vec<Id>,
    /// Whether they are collapsed.
    pub collapsed: bool,
}

/// Sets a relationship line's bend point (RL-09.2) and removes its route, or with null puts the
/// line back on its automatic route (removes both).
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct LayoutBendOperation {
    /// The relationship's id.
    pub id: Id,
    /// The bend point, or `null` for the automatic route.
    #[serde(deserialize_with = "Option::deserialize")]
    pub bend: Option<Bend>,
}

/// Shapes a relationship line by hand (RL-12) and removes its bend, or with null puts the line
/// back on its automatic route (removes both).
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct LayoutRouteOperation {
    /// The relationship's id.
    pub id: Id,
    /// The route, or `null` for the automatic route.
    #[serde(deserialize_with = "Option::deserialize")]
    pub route: Option<RelationshipRoute>,
}

/// Reverses the way a selected line's dashes flow (RL-04.2), or puts them back with false.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct LayoutFlowOperation {
    /// The relationship's id.
    pub id: Id,
    /// Whether the dashes flow the other way.
    pub reversed: bool,
}

/// Locks tables in place (TB-14), or unlocks them with false.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct LayoutLockOperation {
    /// The tables' ids.
    pub ids: Vec<Id>,
    /// Whether they are locked.
    pub locked: bool,
}

// Several objects at once.

/// Deletes tables, relationships, groups and notes together.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ObjectsDeleteOperation {
    /// The objects' ids.
    pub ids: Vec<Id>,
}

/// Sets the color of tables, relationships, groups and notes together.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ObjectsRecolorOperation {
    /// The objects' ids.
    pub ids: Vec<Id>,
    /// A hex color (a note takes a note color), or `null` for each object's default.
    #[serde(deserialize_with = "Option::deserialize")]
    pub color: Option<String>,
}

/// Recreates a clipboard payload at a position. With `name_copies`, every pasted table is named
/// as a copy (`users_copy`, `users_copy_2`) even when its own name is free, as the design
/// preview's paste does (SE-03.1, owner 2026-12-02); without it a free name is kept (imports).
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ObjectsPasteOperation {
    /// The clipboard payload, as JSON text.
    pub json: String,
    /// Where the pasted objects go.
    pub position: Position,
    /// Whether every pasted table is named as a copy.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name_copies: Option<bool>,
    /// Whether an enum or group whose name is taken gets a copy's name too, as tables do (Keep
    /// both of our own files, IM-11.2). Without it an enum joins the one with its name and a
    /// group keeps its name.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub renames_clashes: Option<bool>,
    /// Relationships from pasted tables to tables already in the diagram (an import's foreign
    /// keys, IM-13): `from` has the payload's ids, `to` the diagram's. A clipboard paste has none.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub links_to_diagram: Option<Vec<NewRelationship>>,
}
