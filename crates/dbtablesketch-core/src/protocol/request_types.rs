//! The payload and result of every request (`RequestMap` in
//! `packages/core-protocol/src/requests.ts`, `09-core-interface.md`), from which `ts-rs`
//! generates the protocol's request types (CR-03.13). The handlers still read their payloads from
//! the JSON map with the TypeScript core's checks and messages and write their answers as JSON;
//! these types only describe the protocol, and `tests/request_payloads.rs` reads real payloads
//! and answers into them, so they cannot drift from what the core reads and writes.
//!
//! Each request has a `<Request>Payload` and a `<Request>Result`; `Empty` stands for a payload or
//! result without fields. `catalog.get` answers a `TypeCatalog` and `validate` an `IssueList`,
//! which are generated with the catalog and the events. Bytes (`open`, `import.parse`, `export`,
//! `diff`) are `ArrayBuffer`s in TypeScript and the `{ "$bytes": [...] }` marker in the core's
//! JSON (`Bytes`).

use serde::{Deserialize, Deserializer, Serialize};
use serde_json::{Map, Value};

use super::{Bytes, DbmlDiagnostic, TextChange};
use crate::dialect_conversion::DialectChangeReport;
use crate::geometry::IndexEntry;
use crate::model::{
    ColumnType, Dialect, Enum, Group, Id, Note, Relationship, RelationshipStyle, Schema, Table,
};
use crate::operations::{OperationPayload, Position, SettingsChanges};
use crate::rendering::{Detail, Rect, RenderData, Scope};
use crate::search::{SearchMatch, SearchMatchRule};
use crate::sql_format::SqlFormatOptions;

/// Reads a field that may be `null` but must be present: `Option`'s own reader, which serde
/// otherwise skips for a missing `Option` field.
fn required_nullable<'de, D, T>(deserializer: D) -> Result<Option<T>, D::Error>
where
    D: Deserializer<'de>,
    T: Deserialize<'de>,
{
    Option::deserialize(deserializer)
}

/// A payload or result without fields: `{}`. Written `Record<string, never>` in TypeScript, as
/// `requests.ts` always had it (`ts-rs` writes an empty struct as `Record<symbol, never>`).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(
    feature = "typescript",
    derive(ts_rs::TS),
    ts(export, type = "Record<string, never>")
)]
#[serde(deny_unknown_fields)]
pub struct Empty {}

/// Which core answers: the TypeScript core, the Rust core, or the UI's stand-in.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum CoreKind {
    /// The TypeScript core.
    Ts,
    /// The Rust core.
    Rust,
    /// The UI's stand-in core for tests.
    Stub,
}

/// Formats `open` and `import.parse` read; detected from the bytes when left out.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum InputFormat {
    /// Our own file format.
    Dbtablesketch,
    /// SQL statements.
    Sql,
    /// DBML.
    Dbml,
    /// A Rails schema.
    Rails,
}

/// The formats `export` writes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum ExportFormat {
    /// SQL statements for the diagram's dialect.
    Sql,
    /// Laravel migrations.
    Laravel,
    /// A Laravel Blueprint draft.
    LaravelBlueprint,
    /// AdonisJS migrations.
    Adonis,
    /// Our JSON.
    Json,
    /// DBML.
    Dbml,
    /// Markdown written for AI tools.
    MarkdownAi,
}

// Session.

/// `hello`: the UI's version.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct HelloPayload {
    /// The UI's version.
    pub client_version: String,
}

/// `hello`'s answer: which core this is and what it can do.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct HelloResult {
    /// Which core answers.
    pub core: CoreKind,
    /// The core's version.
    pub core_version: String,
    /// The protocol version the core speaks.
    pub protocol_version: u32,
    /// What the core supports, such as request names and formats.
    pub capabilities: Vec<String>,
}

/// `new`: a new empty diagram.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct NewPayload {
    /// The diagram's name.
    pub name: String,
    /// The diagram's dialect.
    pub dialect: Dialect,
    /// Settings that differ from the defaults.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub settings: Option<SettingsChanges>,
}

/// `new`'s answer.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct NewResult {
    /// The new diagram's id.
    pub document_id: Id,
}

/// `open`: a file's bytes.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct OpenPayload {
    /// The file's bytes.
    #[cfg_attr(feature = "typescript", ts(type = "ArrayBuffer"))]
    pub bytes: Bytes,
    /// The file's format; detected from the bytes when left out.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub format: Option<InputFormat>,
    /// The name of a diagram made from another format (SQL), usually the file's name.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub name: Option<String>,
}

/// `open`'s answer.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct OpenResult {
    /// The opened diagram's id.
    pub document_id: Id,
    /// What was upgraded, skipped or could not be read, for people.
    pub warnings: Vec<String>,
    /// The file is from a newer format_version; editing and saving fail (CR-06.3).
    pub read_only: bool,
}

/// The one format `serialize` writes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum SerializeFormat {
    /// Our own file format.
    Dbtablesketch,
}

/// `serialize`: the open diagram as a file.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SerializePayload {
    /// The file format.
    pub format: SerializeFormat,
    /// Whether the diagram counts as saved afterwards (default true); false gives the bytes for a
    /// recovery draft and leaves dirty alone.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub mark_saved: Option<bool>,
}

/// `serialize`'s answer.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SerializeResult {
    /// The file's bytes.
    #[cfg_attr(feature = "typescript", ts(type = "ArrayBuffer"))]
    pub bytes: Bytes,
}

/// `stats`' answer: sizes for the performance checks.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct StatsResult {
    /// The WebAssembly core's linear memory; 0 for other cores.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub wasm_memory_bytes: u64,
    /// The TypeScript core's used JS heap in its worker, where the browser tells it (D12, D4).
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional, type = "number"))]
    pub core_heap_bytes: Option<u64>,
    /// The number of tables.
    pub tables: usize,
    /// The number of columns.
    pub columns: usize,
    /// The number of relationships.
    pub relationships: usize,
    /// The document revision.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub revision: u64,
}

/// `diagram.summary`'s answer: what a diagram list shows without reading the whole document.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DiagramSummaryResult {
    /// The diagram's id.
    pub document_id: Id,
    /// The diagram's name.
    pub name: String,
    /// The diagram's dialect.
    pub dialect: Dialect,
    /// The diagram's line notation (RL-10), so the canvas draws the ends the same for all.
    pub relationship_style: RelationshipStyle,
    /// The type of a new column given without one (DM-05.4), which a new table's `id` follows.
    pub default_column_type: ColumnType,
    /// The most an autosave waits in server mode while editing goes on, in seconds; `null` is
    /// autosave off (DM-03.4), so the editor follows a change at once (DM-05.6).
    pub autosave_seconds: Option<f64>,
    /// Whether the diagram opens with comments hidden for everyone (DM-05.5).
    pub comments_collapsed: bool,
    /// Whether the diagram is read only (a file from a newer format_version).
    pub read_only: bool,
    /// The number of tables.
    pub tables: usize,
    /// The number of columns.
    pub columns: usize,
    /// The number of relationships.
    pub relationships: usize,
    /// The number of groups.
    pub groups: usize,
    /// The number of notes.
    pub notes: usize,
}

/// `cancel`: stops a running job.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct CancelPayload {
    /// The job's id, as the request that started it answered.
    pub job_id: String,
}

// Editing and history.

/// `apply`: a batch of operations as one undo step.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ApplyPayload {
    /// The undo step's name.
    pub label: String,
    /// Batches with the same key in a row merge into one undo step; `null` never merges.
    #[serde(deserialize_with = "required_nullable")]
    pub merge_key: Option<String>,
    /// The operations, in order.
    pub ops: Vec<OperationPayload>,
}

/// `apply`'s answer.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ApplyResult {
    /// The document revision after the batch.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub revision: u64,
    /// Whether the validation issues changed.
    pub issues_changed: bool,
    /// What a `dialect.change` in the batch did (DB-14.2); left out otherwise.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub dialect_change: Option<DialectChangeReport>,
}

/// `patch.apply`: the operations of a link, with ids the link chose, as one undo step on a diagram
/// without objects (PG-04.3). The core gives every object a new id and lays out the tables and
/// notes without a position. It answers as `apply` does.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct PatchApplyPayload {
    /// The operations, in order; `document.replace` and `objects.paste` are refused.
    pub ops: Vec<OperationPayload>,
    /// The undo step's name.
    pub label: String,
    /// The grid positions are rounded to; whole units when `null` or left out.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional, type = "number | null"))]
    pub snap_step: Option<f64>,
}

/// `undo`'s answer.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct UndoResult {
    /// The document revision after the undo.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub revision: u64,
}

/// `redo`'s answer.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RedoResult {
    /// The document revision after the redo.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub revision: u64,
}

// Viewing.

/// `index.get`'s answer: the light index of every table, group and note.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct IndexGetResult {
    /// One entry per table, group and note.
    pub entries: Vec<IndexEntry>,
}

/// `viewport.set`: what the canvas shows.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ViewportSetPayload {
    /// The visible rectangle, in diagram coordinates.
    pub rect: Rect,
    /// The zoom level.
    pub zoom: f64,
    /// How much of each table to draw.
    pub detail: Detail,
}

/// `viewport.set`'s answer: the objects in the rectangle.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ViewportSetResult {
    /// Render data of each object in view.
    pub render: Vec<RenderData>,
}

/// `object.get`: one object in full.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ObjectGetPayload {
    /// The object's id.
    pub id: Id,
}

/// Full detail of one object for the inspector: the document object itself, tagged by `kind`.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum ObjectDetail {
    /// A table.
    Table {
        /// The table.
        table: Table,
    },
    /// A relationship.
    Relationship {
        /// The relationship.
        relationship: Relationship,
    },
    /// A group.
    Group {
        /// The group.
        group: Group,
    },
    /// A note.
    Note {
        /// The note.
        note: Note,
    },
}

/// `object.get`'s answer.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ObjectGetResult {
    /// The object.
    pub object: ObjectDetail,
}

/// A named enum type with the number of columns using it (`enums.get`).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct EnumDetail {
    /// The enum type as the document holds it.
    #[serde(flatten)]
    pub named_enum: Enum,
    /// The number of columns using it.
    pub column_count: usize,
}

/// `enums.get`'s answer: the diagram's named enum types in full, in the diagram's order, each
/// with the number of columns using it, for the type picker's Enums group and the values row
/// (CO-09.5).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct EnumsGetResult {
    /// The enum types.
    pub enums: Vec<EnumDetail>,
}

/// A schema outside the default one, with the number of tables in it (`schemas.get`).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct SchemaDetail {
    /// The schema as the document holds it.
    #[serde(flatten)]
    pub namespace: Schema,
    /// The number of tables in it.
    pub table_count: usize,
}

/// `schemas.get`'s answer: the diagram's schemas in its order, for the Schema field (DB-09.1).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SchemasGetResult {
    /// The dialect's default schema (`public`, `dbo`); null in a dialect without schemas.
    pub default_name: Option<String>,
    /// The schemas outside the default one.
    pub schemas: Vec<SchemaDetail>,
}

/// `render.get`: render data for a scope, whatever is in view.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RenderGetPayload {
    /// The objects to draw.
    pub scope: Scope,
    /// How much of each table to draw.
    pub detail: Detail,
}

/// `render.get`'s answer.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct RenderGetResult {
    /// Render data of each object in the scope.
    pub render: Vec<RenderData>,
}

/// `view.set`: view options that change what the canvas draws and so the sizes in the light
/// index. Kept for the session, across `new` and `open`; the UI asks for the index and the view
/// again after it.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ViewSetPayload {
    /// Draws every comment under its row and header (CO-12.3).
    pub show_comments: bool,
}

/// `search`: matches over table and column names.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SearchPayload {
    /// The text to look for.
    pub query: String,
    /// The most matches to answer.
    pub limit: usize,
    /// `fuzzy` (the default: letters in order count, and `table.column` searches columns by both
    /// names), `contains` (a name holds the query as written, ignoring case, as the Tables list
    /// search does, NV-07) or `qualified` (the command palette, NV-03: tables whose name contains
    /// the query and columns whose `table.column` contains it, ignoring case, in diagram order,
    /// not ranked).
    #[serde(default, rename = "match")]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub match_rule: Option<SearchMatchRule>,
}

/// `search`'s answer.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SearchResult {
    /// The matches, best first (in diagram order for `qualified`).
    pub matches: Vec<SearchMatch>,
}

// Import and export.

/// `import.parse`: reads a file to import, without changing the diagram.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ImportParsePayload {
    /// The file's bytes.
    #[cfg_attr(feature = "typescript", ts(type = "ArrayBuffer"))]
    pub bytes: Bytes,
    /// The file's format; detected from the bytes when left out.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub format: Option<InputFormat>,
    /// The dialect to read SQL as; detected when left out.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub dialect: Option<Dialect>,
}

/// How many objects an import holds.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ImportStats {
    /// Tables.
    pub tables: usize,
    /// Columns.
    pub columns: usize,
    /// Relationships.
    pub relationships: usize,
    /// Indexes.
    pub indexes: usize,
    /// Groups.
    pub groups: usize,
    /// Notes.
    pub notes: usize,
}

/// Something the importer read differently than written, at a line of the input if it knows one.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ImportWarning {
    /// The line, or `null` when none applies.
    #[serde(deserialize_with = "required_nullable")]
    #[cfg_attr(feature = "typescript", ts(type = "number | null"))]
    pub line: Option<u64>,
    /// The warning, for people.
    pub message: String,
}

/// A statement the importer skipped, at a line of the input if it knows one.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SkippedStatement {
    /// The line, or `null` when none applies.
    #[serde(deserialize_with = "required_nullable")]
    #[cfg_attr(feature = "typescript", ts(type = "number | null"))]
    pub line: Option<u64>,
    /// The statement as written.
    pub statement: String,
}

/// `import.parse`'s answer: what `import.apply` would add.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ImportParseResult {
    /// The parsed import, for `import.apply` and `import.discard`.
    pub import_id: String,
    /// The format the input was read as.
    pub format: InputFormat,
    /// The dialect the input was read as: the one asked for, detected, or the file's own.
    pub dialect: Dialect,
    /// How many objects it holds.
    pub stats: ImportStats,
    /// What was read differently than written.
    pub warnings: Vec<ImportWarning>,
    /// The statements skipped.
    pub skipped: Vec<SkippedStatement>,
    /// The names of tables the diagram already has.
    pub conflicts: Vec<String>,
    /// The names of groups the diagram already has; only for our own files (IM-11.2).
    pub conflicting_groups: Vec<String>,
    /// The names of enums the diagram already has; only for our own files (IM-11.2).
    pub conflicting_enums: Vec<String>,
}

/// What `import.apply` does with a table whose name the diagram already has.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum ImportConflictChoice {
    /// Adds the imported table under a new name.
    KeepBoth,
    /// Replaces the diagram's table with the imported one.
    Override,
}

/// `import.apply`: adds a parsed import to the diagram as one undo step.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ImportApplyPayload {
    /// The parsed import.
    pub import_id: String,
    /// What to do with tables whose names the diagram already has.
    pub on_conflict: ImportConflictChoice,
    /// Where the imported objects' top left goes; beside the tables they link to, else right of
    /// the diagram, when left out (CV-06).
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub position: Option<Position>,
    /// The grid the import is laid out and placed on, as in `layout.auto`; whole units when
    /// `null` or left out.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional, type = "number | null"))]
    pub snap_step: Option<f64>,
}

/// `import.apply`'s answer.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ImportApplyResult {
    /// The document revision after the import.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub revision: u64,
    /// The ids of the objects added.
    pub created_ids: Vec<Id>,
}

/// `import.discard`: forgets a parsed import.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ImportDiscardPayload {
    /// The parsed import.
    pub import_id: String,
}

/// `export`: the diagram, or part of it, in another format.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ExportPayload {
    /// The format to write.
    pub format: ExportFormat,
    /// The objects to write.
    pub scope: Scope,
    /// The format's own options.
    #[cfg_attr(feature = "typescript", ts(type = "Record<string, unknown>"))]
    pub options: Map<String, Value>,
}

/// `export`'s answer: a file.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ExportResult {
    /// The file's name.
    pub filename: String,
    /// The file's media type.
    pub mime: String,
    /// The file's bytes.
    #[cfg_attr(feature = "typescript", ts(type = "ArrayBuffer"))]
    pub bytes: Bytes,
}

// Catalog.

/// `catalog.get`: the column types and default value functions of a dialect
/// (`06-data-model.md`, Type catalog). It answers a `TypeCatalog`.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct CatalogGetPayload {
    /// The dialect.
    pub dialect: Dialect,
}

// Tools.

/// `layout.auto`: reset all positions (CV-05.2). Lays the diagram out by relationships as one
/// undo step named `label`, every position rounded to `snap_step` (whole units when `null` or
/// left out), locked tables left where they are and every line put back on its automatic route.
/// Only scope `"all"` for now.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct LayoutAutoPayload {
    /// The objects to lay out.
    pub scope: Scope,
    /// The undo step's name.
    pub label: String,
    /// The grid positions are rounded to; whole units when `null` or left out.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional, type = "number | null"))]
    pub snap_step: Option<f64>,
}

/// `layout.auto`'s answer.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct LayoutAutoResult {
    /// The document revision after the layout.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub revision: u64,
}

/// `clipboard.copy`: objects as clipboard text.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ClipboardCopyPayload {
    /// The objects to copy.
    pub ids: Vec<Id>,
}

/// `clipboard.copy`'s answer: the objects as our clipboard JSON and as DBML.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct ClipboardCopyResult {
    /// Our clipboard JSON, which `objects.paste` reads.
    pub json: String,
    /// The objects as DBML.
    pub dbml: String,
}

/// `diff`: compares two diagram files (two versions, or a version and the open diagram as
/// `serialize` gives it). Both are read as `open` reads them; a newer app's file may be compared.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DiffPayload {
    /// The older file, compared against.
    #[cfg_attr(feature = "typescript", ts(type = "ArrayBuffer"))]
    pub base: Bytes,
    /// The newer file.
    #[cfg_attr(feature = "typescript", ts(type = "ArrayBuffer"))]
    pub other: Bytes,
}

/// `sql.format`: SQL laid out anew (TL-01). It needs no open document.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SqlFormatPayload {
    /// The SQL.
    pub text: String,
    /// The dialect it is written in.
    pub dialect: Dialect,
    /// How it is laid out; the defaults when left out.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(as = "Option<SqlFormatOptions>", optional))]
    pub options: SqlFormatOptions,
}

/// `sql.format`'s answer.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct SqlFormatResult {
    /// The SQL with the same tokens, but for the case of the words the options name.
    pub text: String,
}

/// What an object in a `diff` is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum DiffObjectKind {
    /// An enum.
    Enum,
    /// A table.
    Table,
    /// A table's column.
    Column,
    /// A table's index.
    Index,
    /// A check of a table or of one of its columns.
    Check,
    /// A relationship.
    Relationship,
    /// A group.
    Group,
    /// A sticky note.
    Note,
}

/// An object only one of the two files has.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DiffObject {
    /// What it is; ids are unique per kind.
    pub kind: DiffObjectKind,
    /// Its id.
    pub id: Id,
    /// The table it is in; left out for what is in no table.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub table_id: Option<Id>,
    /// Its name, null when it has none of its own.
    #[serde(deserialize_with = "required_nullable")]
    pub name: Option<String>,
}

/// One field of an object that both files have, with its two values as the file writes them.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DiffFieldChange {
    /// The field's name in the file format (`name` for a rename), or `column_order` on a table:
    /// the ids of the columns both files have, in each file's order.
    pub field: String,
    /// The value in `base`.
    #[cfg_attr(feature = "typescript", ts(type = "unknown"))]
    pub before: Value,
    /// The value in `other`.
    #[cfg_attr(feature = "typescript", ts(type = "unknown"))]
    pub after: Value,
}

/// An object both files have that differs, in itself or in what is in it.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DiffChangedObject {
    /// What it is; ids are unique per kind.
    pub kind: DiffObjectKind,
    /// Its id.
    pub id: Id,
    /// The table it is in; left out for what is in no table.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional))]
    pub table_id: Option<Id>,
    /// Its name in `other`, null when it has none of its own.
    #[serde(deserialize_with = "required_nullable")]
    pub name: Option<String>,
    /// Its own fields that differ, in alphabetical order, a table's `column_order` last. Empty
    /// when only what is in it differs: a table's columns, indexes and checks, a column's checks.
    pub changes: Vec<DiffFieldChange>,
}

/// `diff`'s answer. Each object once; layout (positions, sizes, colors, collapsed, locked) is no
/// difference.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DiffResult {
    /// Objects only in `other`, in its order, a table before what is in it.
    pub added: Vec<DiffObject>,
    /// Objects in both that differ, in the order of `other`.
    pub changed: Vec<DiffChangedObject>,
    /// Objects only in `base`, in its order.
    pub removed: Vec<DiffObject>,
}

// Code mode.

/// `dbml.get`'s answer: the diagram as DBML text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DbmlGetResult {
    /// The DBML text.
    pub text: String,
    /// The revision of the text, which `dbml.edit` names.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub text_revision: u64,
    /// The errors and notices, in text order; null when the text could not be read (the reader
    /// did not load, for example).
    pub diagnostics: Option<Vec<DbmlDiagnostic>>,
}

/// `dbml.edit`: edits to the DBML text, applied to the diagram.
#[derive(Debug, Clone, PartialEq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DbmlEditPayload {
    /// The edits, in text order and not overlapping, all placed in the text before them.
    pub changes: Vec<TextChange>,
    /// The revision of the text the edits apply to (`text_revision` of the last answer).
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub editor_revision: u64,
    /// The canvas grid new objects are placed on, null or left out for none.
    #[serde(default)]
    #[cfg_attr(feature = "typescript", ts(optional = nullable))]
    pub snap_step: Option<f64>,
}

/// `dbml.format`: how the DBML text is laid out as the app writes it (CM-08).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DbmlFormatPayload {
    /// The revision of the text to lay out (`text_revision` of the last answer).
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub editor_revision: u64,
}

/// `dbml.format`'s answer. The text itself stays as it is until the editor sends the changes.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DbmlFormatResult {
    /// The changes, all of white space, in text order and placed in the text before them; none for
    /// a text that is laid out already.
    pub changes: Vec<TextChange>,
    /// The revision of the text they are for.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub text_revision: u64,
}

/// `dbml.locate`: where an object stands in the DBML text, or what stands at a place of it (CM-07).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case", deny_unknown_fields)]
pub enum DbmlLocatePayload {
    /// The id of a table.
    Table(Id),
    /// A place in the text.
    Position {
        /// The place, in UTF-16 units.
        at: u32,
        /// The revision of the text it is in (`text_revision` of the last answer).
        #[cfg_attr(feature = "typescript", ts(type = "number"))]
        editor_revision: u64,
    },
}

/// `dbml.locate`'s answer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DbmlLocateResult {
    /// The block; null when the text does not have the table, or nothing stands at the place.
    pub block: Option<DbmlBlock>,
    /// The revision of the text the places are in.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub text_revision: u64,
}

/// A block of the DBML text, or one line of a `Ref` that has several.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DbmlBlock {
    /// Where it starts, in UTF-16 units.
    pub from: u32,
    /// Where it ends.
    pub to: u32,
    /// Where its name starts.
    pub name_from: u32,
    /// What it is on the canvas; null for another block, and for one the diagram does not have.
    pub object: Option<DbmlBlockObject>,
}

/// The object a block of the DBML text describes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DbmlBlockObject {
    /// Its kind.
    pub kind: DbmlBlockKind,
    /// Its id.
    pub id: Id,
}

/// The kinds of objects `dbml.locate` finds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum DbmlBlockKind {
    /// A table.
    Table,
    /// A relationship.
    Relationship,
}

/// `dbml.edit`'s answer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DbmlEditResult {
    /// The document revision after the edits.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub revision: u64,
    /// The revision of the text after the edits.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub text_revision: u64,
    /// The errors of the text. With any, the diagram stays as it was.
    pub errors: Vec<DbmlDiagnostic>,
}
