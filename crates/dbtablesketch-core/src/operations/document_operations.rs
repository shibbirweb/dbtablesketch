//! The operation on the whole document (`document-operations.ts` in the TypeScript core): another
//! document takes the open one's place, as one change undo takes back (Restore version, VH-04.2).

use serde_json::{Map, Value};

use super::{Operation, OperationContext};
use crate::document_lookup::collect_object_ids;
use crate::file_format::read_document;
use crate::protocol::{CoreFailure, ErrorCode};

/// `document.replace { json }`: everything of the open document but its id becomes what the
/// `.dbts.json` text holds, read and upgraded as `open` reads a file.
pub struct DocumentReplace;

impl Operation for DocumentReplace {
    fn name(&self) -> &'static str {
        "document.replace"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let Some(text) = operation.get("json").and_then(Value::as_str) else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                "document.replace: json must be text",
            ));
        };
        let read = read_document(text.as_bytes())?;
        if read.is_read_only {
            return Err(CoreFailure::new(
                ErrorCode::Unsupported,
                "This version was tagged by a newer app.",
            ));
        }
        let mut replacement = read.diagram;
        replacement.id.clone_from(&context.document.id);
        for document in [&*context.document, &replacement] {
            context
                .change
                .touch(collect_object_ids(document).into_keys());
        }
        context.change.mark_schema_changed();
        context
            .recorder
            .replace(context.document, |document| document, replacement);
        Ok(())
    }
}
