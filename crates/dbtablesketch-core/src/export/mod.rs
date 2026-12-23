//! Export (`09-core-interface.md`, Export; `export/` in the TypeScript core): the exporter
//! registry, one exporter per output format, and the `export` request. A new format is a new
//! exporter in [`EXPORTERS`], never a growing match; `hello` lists them as `export:<format>`.
//! Exporters need no parser, so they are always built: `core.wasm` exports (D11).

mod dbml_exporter;
mod export_file_name;
mod export_requests;
mod export_scope;
mod json_exporter;
pub mod laravel;
mod markdown_ai_exporter;
pub mod primary_key;
pub mod sql;
pub mod table_order;
#[cfg(test)]
mod tests;
pub mod zip_file;

use serde_json::{Map, Value};

use crate::model::Diagram;
use crate::protocol::CoreFailure;

pub use dbml_exporter::DbmlExporter;
pub use export_file_name::export_file_name;
pub use export_requests::EXPORT_REQUESTS;
pub use export_scope::scoped_document;
pub use json_exporter::JsonExporter;
pub use laravel::LaravelExporter;
pub use markdown_ai_exporter::MarkdownAiExporter;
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

/// The exporters, in the TypeScript core's order.
pub static EXPORTERS: &[&dyn Exporter] = &[
    &SqlExporter,
    &JsonExporter,
    &DbmlExporter,
    &MarkdownAiExporter,
    &LaravelExporter,
];

/// The exporter for a format name, if this core has one.
pub fn exporter_for(format: &str) -> Option<&'static dyn Exporter> {
    EXPORTERS
        .iter()
        .copied()
        .find(|exporter| exporter.format() == format)
}
