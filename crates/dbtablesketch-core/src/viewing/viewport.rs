//! `viewport.set` (`09-core-interface.md`, Viewing: viewport subscription): render data at the
//! asked detail for the objects in the rectangle, the relationships touching them and stubs for
//! their far ends; the core then keeps pushing `changed.upserted` for objects in the rectangle
//! until the next `viewport.set`, `new`, `open` or `close`. Ported from `viewing-requests.ts`
//! with the same checks and messages.

use serde_json::{Map, Value, json};

use super::require_detail;
use crate::core::CoreEnvironment;
use crate::protocol::{CoreFailure, ErrorCode};
use crate::rendering::{Rect, RenderContext, objects_in_rect, render_objects};
use crate::session::{CoreState, Viewport};

/// A finite number from a payload field.
fn finite_number(value: Option<&Value>) -> Option<f64> {
    value
        .and_then(Value::as_f64)
        .filter(|number| number.is_finite())
}

/// The rectangle a payload names (`requireRect`): finite `x`, `y`, `w` and `h`, with a width and
/// height of 0 or more; anything else fails with `invalid_request`.
pub fn require_rect(value: Option<&Value>) -> Result<Rect, CoreFailure> {
    let fields = value.and_then(Value::as_object);
    let number = |name: &str| fields.and_then(|fields| finite_number(fields.get(name)));
    match (number("x"), number("y"), number("w"), number("h")) {
        (Some(x), Some(y), Some(w), Some(h)) if w >= 0.0 && h >= 0.0 => Ok(Rect { x, y, w, h }),
        _ => Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "rect needs finite x, y and a width and height of 0 or more",
        )),
    }
}

/// `viewport.set { rect, zoom, detail }`: keeps the viewport and answers `{ render }`.
pub fn viewport_set_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.require_document()?;
    let rect = require_rect(payload.get("rect"))?;
    let detail = require_detail(payload.get("detail"))?;
    let Some(zoom) = finite_number(payload.get("zoom")).filter(|zoom| *zoom > 0.0) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "zoom must be a number above 0",
        ));
    };
    state.viewport = Some(Viewport { rect, zoom, detail });
    let document = &state.require_document()?.diagram;
    let context = RenderContext::new(document, state.view);
    let in_rect = objects_in_rect(document, &rect, state.view);
    let render = render_objects(&context, &in_rect, detail, true);
    Ok(json!({ "render": render }))
}
