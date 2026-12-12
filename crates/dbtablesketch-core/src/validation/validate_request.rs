//! The `validate` request (`09-core-interface.md`, Tools): the current issues, the
//! same list the `issues` event last pushed (`viewing-requests.ts` in the TypeScript core).

use serde_json::{Map, Value};

use crate::core::{CoreEnvironment, RequestHandler};
use crate::protocol::CoreFailure;
use crate::session::CoreState;

/// The validation requests by name, for the core's request registry.
pub const VALIDATION_REQUESTS: [(&str, RequestHandler); 1] = [("validate", validate_request)];

fn validate_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.require_document()?;
    Ok(serde_json::to_value(&state.issues).unwrap_or(Value::Null))
}
