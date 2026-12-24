//! Our own files take the open diagram's dialect (IM-11.4; `convert-import.ts`): the parsed objects
//! are converted as a dialect change converts a diagram (DB-14), and each column without an exact
//! match is a line of the import log. SQL keeps its types as written (D9 of the
//! import-into-diagram plan).

use super::{ImportWarning, ParsedImport};
use crate::dialect_conversion::{change_dialect, find_dialect_conversion};
use crate::editing::ChangeRecorder;
use crate::model::{Diagram, Id};
use crate::operations::{ChangeTracker, OperationContext};
use crate::protocol::CoreFailure;

/// The parsed import in the diagram's dialect and a warning for each column without an exact
/// match; `None` when nothing is to convert: another format, the same dialect or a pair without a
/// conversion.
pub(super) fn convert_import(
    parsed: &ParsedImport,
    document: &Diagram,
    new_id: &mut dyn FnMut() -> Id,
) -> Result<Option<(ParsedImport, Vec<ImportWarning>)>, CoreFailure> {
    let dialect = document.dialect;
    if !parsed.is_our_own_file() || find_dialect_conversion(parsed.dialect, dialect).is_none() {
        return Ok(None);
    }
    let mut converted = parsed.clone();
    let mut imported = Diagram {
        format: String::new(),
        format_version: document.format_version,
        id: Id::new(),
        name: String::new(),
        description: String::new(),
        dialect: parsed.dialect,
        settings: document.settings.clone(),
        schema: converted.schema,
        layout: converted.layout,
        dbml_text: None,
        meta: document.meta.clone(),
    };
    let report = change_dialect(
        &mut OperationContext {
            document: &mut imported,
            recorder: &mut ChangeRecorder::new(),
            change: &mut ChangeTracker::new(),
            new_id,
            prepared_paste: None,
        },
        dialect,
    )?;
    converted.dialect = dialect;
    converted.schema = imported.schema;
    converted.layout = imported.layout;
    let dialect_name = dialect.display_name();
    // The words the Issues panel has for a dialect change (`columnWithoutExactMatch`).
    let warnings = report
        .columns_without_exact_match
        .into_iter()
        .map(|column| {
            let (table_name, column_name) = (column.table_name, column.column_name);
            let (old_type, new_type) = (column.old_type, column.new_type);
            let message = if old_type == new_type {
                format!(
                    "{table_name}.{column_name} keeps {old_type}, which has no exact match in {dialect_name}"
                )
            } else {
                format!(
                    "{table_name}.{column_name} changed from {old_type} to {new_type}, the nearest {dialect_name} type"
                )
            };
            ImportWarning {
                line: None,
                message,
            }
        })
        .collect();
    Ok(Some((converted, warnings)))
}
