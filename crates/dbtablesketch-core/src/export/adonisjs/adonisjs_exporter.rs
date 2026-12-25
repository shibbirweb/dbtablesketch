//! The `adonis` export (EX-05): a zip of the migration files. Its option `adonis_version` is `"v7"`
//! (the default) or `"v6"`; both take the same files, which name their version at the top.

use serde_json::{Map, Value, json};

use super::knex_dialects::knex_dialect_for;
use super::migration_file::migration_files;
use super::migration_writer::MigrationWriter;
use crate::export::refused_by_database::document_without_refused;
use crate::export::zip_file::ZIP_MIME_TYPE;
use crate::export::{ExportContent, ExportInput, ExportOutput, Exporter, export_file_name};
use crate::protocol::{CoreFailure, ErrorCode};

/// The versions, as the option and as people write them.
const ADONISJS_VERSIONS: [(&str, &str); 2] = [("v7", "AdonisJS 7"), ("v6", "AdonisJS 6")];

fn version_name(options: &Map<String, Value>) -> Result<&'static str, CoreFailure> {
    let version = match options.get("adonis_version") {
        None | Some(Value::Null) => return Ok(ADONISJS_VERSIONS[0].1),
        Some(version) => version,
    };
    ADONISJS_VERSIONS
        .iter()
        .find(|(option, _)| version == option)
        .map(|(_, name)| *name)
        .ok_or_else(|| {
            CoreFailure::new(
                ErrorCode::InvalidRequest,
                "adonis_version must be \"v7\" or \"v6\"",
            )
        })
}

/// Writes the scope as AdonisJS migrations.
#[derive(Debug, Clone, Copy)]
pub struct AdonisJsExporter;

impl Exporter for AdonisJsExporter {
    fn format(&self) -> &'static str {
        "adonis"
    }

    fn write(&self, input: &ExportInput<'_>) -> Result<ExportOutput, CoreFailure> {
        let version_name = version_name(input.options)?;
        let document = input.document;
        let (knex, laravel) = knex_dialect_for(document.dialect).ok_or_else(|| {
            let dialect_name = json!(document.dialect);
            CoreFailure::with_details(
                ErrorCode::Unsupported,
                format!(
                    "AdonisJS migrations are not written for {}",
                    dialect_name.as_str().unwrap_or_default()
                ),
                Map::from_iter([("dialect".to_owned(), dialect_name)]),
            )
        })?;
        let taken_document = document_without_refused(document, laravel.sql);
        let migrations = MigrationWriter::new(
            &taken_document,
            input.whole_document,
            knex,
            laravel,
            version_name,
        )
        .migrations();
        Ok(ExportOutput {
            filename: export_file_name(&document.name, "-adonis-migrations.zip"),
            mime: ZIP_MIME_TYPE.to_owned(),
            content: ExportContent::Files(migration_files(&migrations, input.exported_at)),
        })
    }
}
