//! Import (`09-core-interface.md`, Import; `import/` in the TypeScript core): the importer
//! registry, one importer per input format (CR-02.1, IM-02), and the `import.parse`,
//! `import.apply` and `import.discard` requests. A new format is a new importer in
//! [`IMPORTERS`], never a growing match.
//!
//! The import boundary (D11, D1 of the rust-core-wasm plan): only the parse needs the parsers,
//! so only it sits behind cargo features: `import` for the JSON, SQL and Rails parsers
//! (`import.wasm`), `dbml-import` for the DBML parser (`dbml.wasm`), and `import-parsers`, which
//! both turn on, for what they share ([`Importer::start`], [`ImportParse`]). The requests, the
//! import sessions, detection and applying are always built. With a parser the core parses in
//! process, as it does natively; without any (`core.wasm`) the import job waits for the parse done
//! outside ([`outside_parse`]): the host takes the parse request with
//! [`crate::Core::take_import_parse_requests`], parses the bytes in the module that has the
//! format's parser and hands the steps back with `Core::deliver_import_progress`,
//! `deliver_import_result` and `deliver_import_failure`.

mod convert_import;
mod dbml_importer;
#[cfg(all(test, feature = "import", feature = "dbml-import"))]
mod dbml_importer_tests;
mod dbml_layout;
#[cfg(feature = "dbml-import")]
mod dbml_parse;
mod foreign_key_columns;
mod import_layout;
mod import_placement;
#[cfg(all(test, feature = "import"))]
mod import_placement_tests;
mod import_requests;
mod json_importer;
mod links_to_diagram;
#[cfg(all(test, feature = "import"))]
mod links_to_diagram_tests;
mod open_imported;
#[cfg(all(test, feature = "import"))]
mod our_files_tests;
#[cfg(not(feature = "import-parsers"))]
mod outside_parse;
#[cfg(all(test, not(feature = "import-parsers")))]
mod outside_parse_tests;
mod parse_import;
pub mod rails;
pub mod sql;
#[cfg(all(test, feature = "import"))]
mod tests;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::clipboard::{CLIPBOARD_FORMAT, CLIPBOARD_FORMAT_VERSION};
use crate::file_format::write_compact_json;
#[cfg(feature = "import-parsers")]
use crate::jobs::WorkSlice;
use crate::model::{Dialect, Id, Layout, ReferentialAction, SchemaSection};
#[cfg(feature = "import-parsers")]
use crate::protocol::CoreFailure;

pub use dbml_importer::DbmlImporter;
pub(crate) use dbml_layout::dbml_layout;
pub(crate) use import_placement::{ImportPlacement, import_position};
use import_requests::prepared_paste;
pub use import_requests::{IMPORT_REQUESTS, paste_operation};
pub use json_importer::JsonImporter;
pub use open_imported::{IMPORTED_OPEN_FORMATS, detect_open_format, start_open_imported};
pub use parse_import::{
    FIRST_IMPORT_POSITION, ImportCompletion, check_import_request, check_import_size,
    check_input_length, start_import_parse, text_of, unsupported_format,
};
pub use rails::RailsImporter;
pub use sql::SqlImporter;

/// The importers, in the order detection asks them: our JSON first, then Rails, whose views hold
/// SQL, then DBML, whose default values and notes can, then SQL.
pub static IMPORTERS: &[&dyn Importer] =
    &[&JsonImporter, &RailsImporter, &DbmlImporter, &SqlImporter];

/// The largest input `import.parse` reads in Phase 1 (IM-06.2), checked before parsing.
pub const LARGEST_IMPORT_BYTES: usize = 10 * 1024 * 1024;

/// The importer for a format name, if this core has one.
pub fn importer_for(format: &str) -> Option<&'static dyn Importer> {
    IMPORTERS
        .iter()
        .copied()
        .find(|importer| importer.format() == format)
}

/// The first importer whose format the text looks like.
pub fn detect_importer(text: &str) -> Option<&'static dyn Importer> {
    IMPORTERS
        .iter()
        .copied()
        .find(|importer| importer.detects(text))
}

/// One entry of the import log that is not a skipped statement (IM-04).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ImportWarning {
    /// The input line it is about, or `None` when no line applies.
    pub line: Option<u64>,
    /// One sentence for people.
    pub message: String,
}

/// A statement the importer did not read (a view, an `INSERT`), for the import log.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SkippedStatement {
    /// The line the statement starts on, or `None` when no line applies.
    pub line: Option<u64>,
    /// What was skipped, such as `CREATE VIEW book_titles`.
    pub statement: String,
}

/// A foreign key whose table is looked up by name: its own side is found, the other as written.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ImportedForeignKey {
    /// The line it is written on.
    pub line: u64,
    /// The constraint's name, if written.
    pub name: Option<String>,
    /// Its table, by its id in the parsed schema.
    pub from_table_id: Id,
    /// Its columns, by their ids in the parsed schema.
    pub from_column_ids: Vec<Id>,
    /// Columns it names on its own table that the table does not have.
    pub missing_from_columns: Vec<String>,
    /// The referenced table's schema as written, or `None` when none is written.
    pub to_schema: Option<String>,
    /// The referenced table.
    pub to_table: String,
    /// The referenced columns; `None` when none are written: the table's primary key.
    pub to_columns: Option<Vec<String>>,
    /// `ON DELETE`.
    pub on_delete: Option<ReferentialAction>,
    /// `ON UPDATE`.
    pub on_update: Option<ReferentialAction>,
}

/// What every importer gives back: the parsed objects, which `import.apply` pastes through
/// `objects.paste` (new ids, one undo step), and the import log. It crosses the import boundary
/// as JSON: `import.wasm` serializes it and `core.wasm` reads it back.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ParsedImport {
    /// The format the input was read as, such as `dbtablesketch` or `sql`.
    pub format: String,
    /// The dialect the input was read as (IM-02.1): chosen, detected or the file's own.
    pub dialect: Dialect,
    /// The parsed objects.
    pub schema: SchemaSection,
    /// Their layout.
    pub layout: Layout,
    /// Warnings, sorted by line once the parse ends.
    pub warnings: Vec<ImportWarning>,
    /// Statements not read, sorted by line once the parse ends.
    pub skipped: Vec<SkippedStatement>,
    /// Foreign keys to tables that are not in the input; they can be on the canvas (IM-13).
    pub outside_foreign_keys: Vec<ImportedForeignKey>,
    /// The text itself when it is DBML: a new diagram keeps it as its code (CM-09.2).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dbml_text: Option<String>,
}

/// A parsed import as a clipboard payload, written straight to text (no JSON value in between:
/// a 1 MiB import's payload is about 1.5 MB).
#[derive(Serialize)]
struct ImportClipboardText<'parsed> {
    format: &'static str,
    format_version: u32,
    dialect: &'parsed Dialect,
    schema: &'parsed SchemaSection,
    layout: &'parsed Layout,
}

impl ParsedImport {
    /// Whether the input was a file of our own format, whose enums clash by name as groups do and
    /// whose types are converted (IM-11).
    pub fn is_our_own_file(&self) -> bool {
        self.format == JsonImporter.format()
    }

    /// The parsed objects as a clipboard payload, the `json` text of `objects.paste`, with
    /// `layout` as their places: their own, or the one the import is laid out in (CV-06.3).
    pub fn clipboard_text(&self, layout: &Layout) -> String {
        write_compact_json(&ImportClipboardText {
            format: CLIPBOARD_FORMAT,
            format_version: CLIPBOARD_FORMAT_VERSION,
            dialect: &self.dialect,
            schema: &self.schema,
            layout,
        })
    }

    /// The `stats` of the `import.parse` result; the `link_count` links to tables on the canvas
    /// count as relationships (IM-13).
    pub fn stats(&self, link_count: usize) -> Value {
        let tables = &self.schema.tables;
        json!({
            "tables": tables.len(),
            "columns": tables.iter().map(|table| table.columns.len()).sum::<usize>(),
            "relationships": self.schema.relationships.len() + link_count,
            "indexes": tables.iter().map(|table| table.indexes.len()).sum::<usize>(),
            "groups": self.schema.groups.len(),
            "notes": self.schema.notes.len(),
        })
    }
}

/// What an importer reads.
#[cfg(feature = "import-parsers")]
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ImportInput {
    /// The input as text (UTF-8, byte order mark removed).
    pub text: String,
    /// The raw bytes, for importers that read them directly.
    pub bytes: Vec<u8>,
    /// The dialect the user chose, or `None` to detect it.
    pub dialect: Option<Dialect>,
    /// The open diagram's dialect, used when the input does not show its own; `None` for `open`.
    pub diagram_dialect: Option<Dialect>,
    /// Statements an earlier attempt at this parse crashed on (CR-04.7, in `import.wasm`): each
    /// is reported as a statement that could not be read and skipped without reading it. Always
    /// empty natively.
    pub failed_statements: Vec<FailedStatement>,
}

/// A statement that crashed an earlier attempt at a parse, by its place among the input's
/// statements as [`StatementWatch`] heard it.
#[cfg(feature = "import-parsers")]
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FailedStatement {
    /// The statement's index among the input's statements, counted from 0.
    pub index: u64,
    /// Why it stopped the parse, shown in the statement's warning.
    pub reason: String,
}

/// Hears which statement a parse reads, so a host whose parser can crash on a statement (a stack
/// overflow in `import.wasm`, CR-04.7) knows which one did and can start again without it.
#[cfg(feature = "import-parsers")]
pub trait StatementWatch {
    /// The parse starts reading the statement at `index` (counted from 0).
    fn statement_starts(&mut self, index: u64);
    /// The parse has read the statement it last started.
    fn statement_ends(&mut self);
}

/// Where a parse is after a slice of work.
#[derive(Debug)]
pub enum ImportStep {
    /// More to read: `done` of `total` units. The SQL importer counts statements.
    Working {
        /// Units read.
        done: u64,
        /// Units in all.
        total: u64,
    },
    /// The input is read.
    Finished(Box<ParsedImport>),
}

/// A parse under way, advanced in slices so a long import reports progress and can be cancelled.
#[cfg(feature = "import-parsers")]
pub trait ImportParse: std::fmt::Debug {
    /// Reads until the slice is used up (checking [`WorkSlice::is_used_up`] at clean points,
    /// such as between statements) or the input is read. Fails with `parse_error` when the input
    /// cannot be read.
    fn advance(&mut self, slice: &mut WorkSlice<'_>) -> Result<ImportStep, CoreFailure>;

    /// Tells `watch` each statement the parse starts and ends reading. Formats without
    /// statements ignore it.
    fn watch_statements(&mut self, _watch: Box<dyn StatementWatch>) {}
}

/// One input format. Its name and detection are always built, so a core without the parsers still
/// picks the format; only [`Importer::start`] needs the parser's feature.
pub trait Importer: Sync {
    /// The format's name, listed in `capabilities` as `import:<format>`.
    fn format(&self) -> &'static str;

    /// Whether `hello` lists `import:<format>`. False while an importer is still being built, so
    /// the conformance suite does not run checks it cannot pass yet (D6 of the rust-core-import
    /// plan); its requests still work.
    fn is_reported(&self) -> bool {
        true
    }

    /// Whether the text looks like this format (IM-02 detection); asked in registry order.
    fn detects(&self, text: &str) -> bool;

    /// Starts reading the input; nothing is read until the parse is advanced. `None` when this
    /// build leaves the format's parser out.
    #[cfg(feature = "import-parsers")]
    fn start(&self, _input: ImportInput) -> Option<Box<dyn ImportParse>> {
        None
    }
}
