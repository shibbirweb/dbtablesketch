//! The `laravel` export (EX-03; `laravel-exporter.ts`): a zip of the migration files, without
//! options.

use serde_json::{Map, json};

use super::column_types::laravel_dialect_for;
use super::migration_file::migration_files;
use super::migration_writer::MigrationWriter;
use crate::export::refused_by_database::document_without_refused;
use crate::export::zip_file::ZIP_MIME_TYPE;
use crate::export::{ExportContent, ExportInput, ExportOutput, Exporter, export_file_name};
use crate::protocol::{CoreFailure, ErrorCode};

/// Writes the scope as Laravel 13 migrations.
#[derive(Debug, Clone, Copy)]
pub struct LaravelExporter;

impl Exporter for LaravelExporter {
    fn format(&self) -> &'static str {
        "laravel"
    }

    fn write(&self, input: &ExportInput<'_>) -> Result<ExportOutput, CoreFailure> {
        let document = input.document;
        let laravel = laravel_dialect_for(document.dialect).ok_or_else(|| {
            let dialect_name = json!(document.dialect);
            CoreFailure::with_details(
                ErrorCode::Unsupported,
                format!(
                    "Laravel migrations are written for MySQL, MariaDB, PostgreSQL and SQLite for now, not {}",
                    dialect_name.as_str().unwrap_or_default()
                ),
                Map::from_iter([("dialect".to_owned(), dialect_name)]),
            )
        })?;
        let taken_document = document_without_refused(document, laravel.sql);
        let migrations =
            MigrationWriter::new(&taken_document, input.whole_document, laravel).migrations();
        Ok(ExportOutput {
            filename: export_file_name(&document.name, "-laravel-migrations.zip"),
            mime: ZIP_MIME_TYPE.to_owned(),
            content: ExportContent::Files(migration_files(&migrations, input.exported_at)),
        })
    }
}
