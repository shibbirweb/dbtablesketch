//! The `export` request (`09-core-interface.md`, Export; `export-requests.ts`): the scope is cut
//! first (EX-01.2), then the format's exporter writes it. Read-only diagrams export too
//! (CR-06.3). The text travels as bytes.

use serde_json::{Map, Value, json};

use super::{ExportInput, exporter_for, scoped_document};
use crate::core::{CoreEnvironment, RequestHandler};
use crate::protocol::{Bytes, CoreFailure, ErrorCode, javascript_text};
use crate::session::CoreState;

/// The export requests by name, for the core's request registry.
pub const EXPORT_REQUESTS: [(&str, RequestHandler); 1] = [("export", export_request)];

fn export_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = &state.require_document()?.diagram;
    let format = payload.get("format");
    let Some(exporter) = format.and_then(Value::as_str).and_then(exporter_for) else {
        let mut details = Map::new();
        if let Some(format) = format {
            details.insert("format".to_owned(), format.clone());
        }
        return Err(CoreFailure::with_details(
            ErrorCode::Unsupported,
            format!("This core cannot export {} yet", javascript_text(format)),
            details,
        ));
    };
    let no_options = Map::new();
    let options = match payload.get("options") {
        None | Some(Value::Null) => &no_options,
        Some(Value::Object(options)) => options,
        Some(_) => {
            return Err(CoreFailure::new(
                ErrorCode::InvalidRequest,
                "export options must be an object",
            ));
        }
    };
    let scoped = scoped_document(document, payload.get("scope"))?;
    let output = exporter.write(&ExportInput {
        document: &scoped,
        whole_document: document,
        options,
    })?;
    Ok(json!({
        "filename": output.filename,
        "mime": output.mime,
        "bytes": Bytes(output.text.into_bytes()).into_json(),
    }))
}
