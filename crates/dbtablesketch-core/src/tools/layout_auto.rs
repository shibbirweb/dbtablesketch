//! `layout.auto` (`09-core-interface.md`, Tools; CV-05.2): lays the whole diagram out with the
//! tidy layout as one undo step named by the request's label.

use serde_json::{Map, Value, json};

use super::auto_layout::auto_layout_operations;
use crate::core::CoreEnvironment;
use crate::editing::apply_as_one_step;
use crate::protocol::{CoreFailure, ErrorCode};
use crate::session::CoreState;

pub(super) fn layout_auto_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.require_editable_document("layout.auto")?;
    if payload.get("scope").and_then(Value::as_str) != Some("all") {
        return Err(CoreFailure::new(
            ErrorCode::Unsupported,
            "layout.auto lays out the whole diagram only (scope all)",
        ));
    }
    let Some(label) = payload.get("label").and_then(Value::as_str) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "layout.auto needs a label for the undo history",
        ));
    };
    let snap_step = match payload.get("snap_step") {
        None | Some(Value::Null) => None,
        Some(step) => match step.as_f64() {
            Some(step) if step > 0.0 => Some(step),
            _ => {
                return Err(CoreFailure::new(
                    ErrorCode::InvalidRequest,
                    "snap_step must be a number above 0 or null",
                ));
            }
        },
    };
    let document = state.require_editable_document("layout.auto")?;
    let operations = auto_layout_operations(document, state.view, snap_step);
    if !operations.is_empty() {
        apply_as_one_step(state, environment, label, None, &operations)?;
    }
    Ok(json!({ "revision": state.revision }))
}
