//! DBML export (`dbml-exporter.ts`): the scope written by the same DBML writer the clipboard uses
//! for plain text. The whole diagram is its code as the person wrote it, when it has one (CM-10.1).

use super::{ExportContent, ExportInput, ExportOutput, Exporter, export_file_name};
use crate::dbml::write_dbml;
use crate::protocol::CoreFailure;

/// Writes the scope as DBML. A part of a diagram has no code of its own (`scoped_document`).
#[derive(Debug, Clone, Copy)]
pub struct DbmlExporter;

impl Exporter for DbmlExporter {
    fn format(&self) -> &'static str {
        "dbml"
    }

    fn write(&self, input: &ExportInput<'_>) -> Result<ExportOutput, CoreFailure> {
        let document = input.document;
        Ok(ExportOutput {
            filename: export_file_name(&document.name, ".dbml"),
            mime: "text/plain".to_owned(),
            content: ExportContent::Text(
                document
                    .dbml_text
                    .clone()
                    .unwrap_or_else(|| write_dbml(&document.schema)),
            ),
        })
    }
}
