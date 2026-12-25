//! `clipboard.copy` (`09-core-interface.md`, Tools): our JSON payload of the copied objects, and
//! the same objects as DBML for a plain-text paste elsewhere. Read-only diagrams copy too.

use serde_json::{Map, Value, json};

use crate::clipboard::{build_clipboard, clipboard_json_text};
use crate::core::CoreEnvironment;
use crate::dbml::write_dbml_as;
use crate::protocol::CoreFailure;
use crate::session::CoreState;

pub(super) fn clipboard_copy_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = &state.require_document()?.diagram;
    // `ids` that is not a list is refused like an empty one.
    let ids = payload
        .get("ids")
        .and_then(Value::as_array)
        .map_or(&[][..], Vec::as_slice);
    let clipboard = build_clipboard(document, ids, "clipboard.copy")?;
    let schema = clipboard.schema.into_schema_section()?;
    Ok(json!({
        "json": clipboard_json_text(document.dialect, &schema, &clipboard.layout),
        "dbml": write_dbml_as(&schema, document.settings.code_relationships),
    }))
}
