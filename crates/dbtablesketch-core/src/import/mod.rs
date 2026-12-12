//! Import (`09-core-interface.md`, Import; `import/` in the TypeScript core): the importer
//! registry, one importer per input format (CR-02.1, IM-02), and the `import.parse`,
//! `import.apply` and `import.discard` requests. A new format is a new importer in
//! [`IMPORTERS`], never a growing match. The whole module sits behind the `import` cargo feature,
//! so `core.wasm` builds without the parsers and `import.wasm` with them (D11).

mod import_requests;
mod json_importer;
mod open_imported;
mod parse_import;
pub mod sql;
#[cfg(test)]
mod tests;

use std::fmt::Debug;

use serde::Serialize;
use serde_json::{Value, json};

use crate::clipboard::{CLIPBOARD_FORMAT, CLIPBOARD_FORMAT_VERSION};
use crate::jobs::WorkSlice;
use crate::model::{Dialect, Layout, SchemaSection};
use crate::protocol::CoreFailure;

pub use import_requests::{IMPORT_REQUESTS, paste_operation};
pub use json_importer::JsonImporter;
pub use open_imported::{IMPORTED_OPEN_FORMATS, detect_open_format, start_open_imported};
pub use parse_import::{
    FIRST_IMPORT_POSITION, ImportCompletion, check_import_request, check_import_size,
    start_import_parse, text_of,
};
pub use sql::SqlImporter;

/// The importers, in the order detection asks them: our JSON first, then SQL.
pub static IMPORTERS: &[&dyn Importer] = &[&JsonImporter, &SqlImporter];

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
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ImportWarning {
    /// The input line it is about, or `None` when no line applies.
    pub line: Option<u64>,
    /// One sentence for people.
    pub message: String,
}

/// A statement the importer did not read (a view, an `INSERT`), for the import log.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SkippedStatement {
    /// The line the statement starts on, or `None` when no line applies.
    pub line: Option<u64>,
    /// What was skipped, such as `CREATE VIEW book_titles`.
    pub statement: String,
}

/// What every importer gives back: the parsed objects, which `import.apply` pastes through
/// `objects.paste` (new ids, one undo step), and the import log.
#[derive(Debug, Clone, PartialEq)]
pub struct ParsedImport {
    /// The format the input was read as, such as `dbtablesketch` or `sql`.
    pub format: &'static str,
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
}

impl ParsedImport {
    /// The parsed objects as a clipboard payload, the `json` text of `objects.paste`.
    pub fn clipboard_text(&self) -> String {
        json!({
            "format": CLIPBOARD_FORMAT,
            "format_version": CLIPBOARD_FORMAT_VERSION,
            "dialect": self.dialect,
            "schema": self.schema,
            "layout": self.layout,
        })
        .to_string()
    }

    /// The `stats` of the `import.parse` result.
    pub fn stats(&self) -> Value {
        let tables = &self.schema.tables;
        json!({
            "tables": tables.len(),
            "columns": tables.iter().map(|table| table.columns.len()).sum::<usize>(),
            "relationships": self.schema.relationships.len(),
            "indexes": tables.iter().map(|table| table.indexes.len()).sum::<usize>(),
            "groups": self.schema.groups.len(),
            "notes": self.schema.notes.len(),
        })
    }
}

/// What an importer reads.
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
pub trait ImportParse: Debug {
    /// Reads until the slice is used up (checking [`WorkSlice::is_used_up`] at clean points,
    /// such as between statements) or the input is read. Fails with `parse_error` when the input
    /// cannot be read.
    fn advance(&mut self, slice: &mut WorkSlice<'_>) -> Result<ImportStep, CoreFailure>;
}

/// One input format.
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

    /// Starts reading the input; nothing is read until the parse is advanced.
    fn start(&self, input: ImportInput) -> Box<dyn ImportParse>;
}
