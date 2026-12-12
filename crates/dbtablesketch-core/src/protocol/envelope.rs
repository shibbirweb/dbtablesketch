//! The message envelope (`09-core-interface.md`, Message envelope): requests carry `v`, `id`,
//! `type` and `payload`; responses echo `id` with `ok` and either `revision` and `result` or
//! `error`; events carry `event`, `revision` and `payload`.

use serde_json::{Map, Value, json};

use super::errors::CoreFailure;

/// The protocol version this core speaks (`PROTOCOL_VERSION` in `envelope.ts`).
pub const PROTOCOL_VERSION: u32 = 1;

/// Every request name, in the order of `09-core-interface.md` (`requestTypes` in
/// `requests.ts`). A name here that the core has no handler for is `unsupported`; any other name
/// is `invalid_request`.
pub const REQUEST_TYPES: [&str; 29] = [
    "hello",
    "new",
    "open",
    "close",
    "serialize",
    "stats",
    "diagram.summary",
    "cancel",
    "apply",
    "undo",
    "redo",
    "index.get",
    "viewport.set",
    "object.get",
    "enums.get",
    "render.get",
    "view.set",
    "search",
    "import.parse",
    "import.apply",
    "import.discard",
    "export",
    "catalog.get",
    "layout.auto",
    "validate",
    "clipboard.copy",
    "diff",
    "dbml.get",
    "dbml.edit",
];

/// A successful response to request `request_id`.
pub fn success_message(request_id: &Value, revision: u64, result: Value) -> Value {
    json!({
        "v": PROTOCOL_VERSION,
        "id": request_id,
        "ok": true,
        "revision": revision,
        "result": result,
    })
}

/// A failed response to request `request_id`; `details` is left out when there are none.
pub fn failure_message(request_id: &Value, failure: &CoreFailure) -> Value {
    let mut error = Map::new();
    error.insert("code".into(), json!(failure.code));
    error.insert("message".into(), json!(failure.message));
    if let Some(details) = &failure.details {
        error.insert("details".into(), Value::Object(details.clone()));
    }
    json!({
        "v": PROTOCOL_VERSION,
        "id": request_id,
        "ok": false,
        "error": error,
    })
}

/// An event pushed without a request.
pub fn event_message(event: &str, revision: u64, payload: Value) -> Value {
    json!({
        "v": PROTOCOL_VERSION,
        "event": event,
        "revision": revision,
        "payload": payload,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::ErrorCode;

    #[test]
    fn a_failure_without_details_leaves_details_out() {
        let failure = CoreFailure::new(ErrorCode::NoDocument, "No diagram is open");
        let message = failure_message(&json!(7), &failure);
        assert_eq!(
            message,
            json!({
                "v": 1,
                "id": 7,
                "ok": false,
                "error": { "code": "no_document", "message": "No diagram is open" },
            })
        );
    }

    #[test]
    fn a_success_carries_the_revision() {
        let message = success_message(&json!(3), 12, json!({}));
        assert_eq!(message["revision"], json!(12));
        assert_eq!(message["ok"], json!(true));
    }
}
