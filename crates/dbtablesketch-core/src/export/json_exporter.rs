//! JSON export (EX-06.1; `json-exporter.ts`): the full `.dbts.json` document of the scope,
//! written exactly the way saving writes it, so importing or opening it gives the same diagram.
//! A diagram from a newer `format_version` (open read-only) is refused: writing it would drop the
//! fields this version does not know (`06-data-model.md`, File format).

use super::{ExportContent, ExportInput, ExportOutput, Exporter};
use crate::file_format::{
    CURRENT_FORMAT_VERSION, FILE_MIME_TYPE, diagram_file_name, write_document,
};
use crate::protocol::{CoreFailure, ErrorCode};

/// Writes the scope as our own file format.
#[derive(Debug, Clone, Copy)]
pub struct JsonExporter;

impl Exporter for JsonExporter {
    fn format(&self) -> &'static str {
        "json"
    }

    fn write(&self, input: &ExportInput<'_>) -> Result<ExportOutput, CoreFailure> {
        let document = input.document;
        if document.format_version != CURRENT_FORMAT_VERSION {
            return Err(CoreFailure::new(
                ErrorCode::Unsupported,
                "This diagram comes from a newer version of DBTableSketch, so it cannot be written as JSON here; export it as SQL or DBML instead",
            ));
        }
        Ok(ExportOutput {
            filename: diagram_file_name(&document.name),
            mime: FILE_MIME_TYPE.to_owned(),
            content: ExportContent::Text(write_document(document)),
        })
    }
}
