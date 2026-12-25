//! Export (`09-core-interface.md`, Export; `export/` in the TypeScript core): the exporter
//! registry, one exporter per output format, and the `export` request. A new format is a new
//! exporter in `FILE_EXPORTERS`, never a growing match, and a name in [`EXPORT_FORMATS`]; `hello`
//! lists them as `export:<format>`. Our own file and DBML, in [`CORE_EXPORTERS`], are always built.
//! The others stand behind the `file-exports` feature: `core.wasm` leaves them to `export.wasm`
//! (D11, `outside_export.rs`).

#[cfg(feature = "file-exports")]
pub mod adonisjs;
#[cfg(feature = "file-exports")]
pub mod blueprint;
mod dbml_exporter;
mod export_file_name;
mod export_requests;
mod export_scope;
mod json_exporter;
#[cfg(feature = "file-exports")]
pub mod laravel;
#[cfg(feature = "file-exports")]
mod markdown_ai_exporter;
#[cfg(feature = "file-exports")]
mod migration_order;
#[cfg(not(feature = "file-exports"))]
mod outside_export;
#[cfg(all(test, not(feature = "file-exports")))]
mod outside_export_tests;
#[cfg(feature = "file-exports")]
pub mod primary_key;
#[cfg(feature = "file-exports")]
mod refused_by_database;
#[cfg(feature = "file-exports")]
pub mod sql;
#[cfg(feature = "file-exports")]
pub mod table_order;
#[cfg(test)]
mod tests;
#[cfg(feature = "file-exports")]
pub mod zip_file;

use serde_json::{Map, Value};

use crate::model::Diagram;
use crate::protocol::CoreFailure;

#[cfg(feature = "file-exports")]
pub use adonisjs::AdonisJsExporter;
#[cfg(feature = "file-exports")]
pub use blueprint::BlueprintExporter;
pub use dbml_exporter::DbmlExporter;
pub use export_file_name::export_file_name;
pub use export_requests::{EXPORT_REQUESTS, WrittenExport, write_export};
pub use export_scope::scoped_document;
pub use json_exporter::JsonExporter;
#[cfg(feature = "file-exports")]
pub use laravel::LaravelExporter;
#[cfg(feature = "file-exports")]
pub use markdown_ai_exporter::MarkdownAiExporter;
#[cfg(feature = "file-exports")]
pub use sql::SqlExporter;

/// What every exporter takes: the diagram cut to the export scope (EX-01.2), the request's
/// options and the time.
#[derive(Debug, Clone, Copy)]
pub struct ExportInput<'input> {
    /// The diagram with only the objects in the scope.
    pub document: &'input Diagram,
    /// The diagram before the cut, for what a scope names outside itself (EX-10.5).
    pub whole_document: &'input Diagram,
    /// The request's options, `{}` when it sent none.
    pub options: &'input Map<String, Value>,
    /// The time of the export, in milliseconds since the Unix epoch, from the core's clock.
    pub exported_at: u64,
}

/// One file of an export that gives several.
#[cfg(feature = "file-exports")]
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ExportedFile {
    /// The path inside the zip, with `/` between folders.
    pub path: String,
    /// The file's text, written as UTF-8.
    pub text: String,
}

/// What an exporter wrote.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ExportContent {
    /// One text; it travels as UTF-8 bytes.
    Text(String),
    /// Several files, which leave the core as one zip, in this order.
    #[cfg(feature = "file-exports")]
    Files(Vec<ExportedFile>),
}

/// What every exporter gives back: the text or the files, with the file name and media type.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ExportOutput {
    /// The suggested file name, such as `Shop.dbts.json`.
    pub filename: String,
    /// The media type of a text, such as `application/json`; several files always travel as
    /// `application/zip`.
    pub mime: String,
    /// The exported text or files.
    pub content: ExportContent,
}

/// One output format.
pub trait Exporter: Sync {
    /// The format's name in `export` requests and `export:<format>` capabilities.
    fn format(&self) -> &'static str;

    /// Writes the export; fails with a [`CoreFailure`] for options or a diagram it cannot write.
    fn write(&self, input: &ExportInput<'_>) -> Result<ExportOutput, CoreFailure>;
}

/// Every format the `export` request takes, whatever the build: first the TypeScript core's, in its
/// order, then `adonis`, which only the Rust core writes.
pub const EXPORT_FORMATS: [&str; 7] = [
    "sql",
    "json",
    "dbml",
    "markdown_ai",
    "laravel",
    "laravel_blueprint",
    "adonis",
];

/// The exporters every build has: the formats the clipboard writes too.
pub static CORE_EXPORTERS: &[&dyn Exporter] = &[&JsonExporter, &DbmlExporter];

/// The exporters `core.wasm` leaves to `export.wasm`.
#[cfg(feature = "file-exports")]
pub static FILE_EXPORTERS: &[&dyn Exporter] = &[
    &SqlExporter,
    &MarkdownAiExporter,
    &LaravelExporter,
    &BlueprintExporter,
    &AdonisJsExporter,
];

/// The exporter for a format name, if this build has one.
pub fn exporter_for(format: &str) -> Option<&'static dyn Exporter> {
    let exporters = CORE_EXPORTERS.iter();
    #[cfg(feature = "file-exports")]
    let exporters = exporters.chain(FILE_EXPORTERS);
    exporters
        .copied()
        .find(|exporter| exporter.format() == format)
}
