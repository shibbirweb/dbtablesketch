//! `search { query, limit, match? }` (`09-core-interface.md`, Viewing): matches over tables and
//! columns, with the TypeScript core's checks and message (`viewing-requests.ts`).

use serde_json::{Map, Value, json};

use crate::core::CoreEnvironment;
use crate::protocol::{CoreFailure, ErrorCode};
use crate::search::{SearchMatchRule, search_document};
use crate::session::CoreState;

/// A whole number of 0 or more (`Number.isInteger` and not below 0), as a count.
fn whole_count(value: Option<&Value>) -> Option<usize> {
    let value = value?;
    if let Some(count) = value.as_u64() {
        return Some(usize::try_from(count).unwrap_or(usize::MAX));
    }
    value
        .as_f64()
        .filter(|number| number.is_finite() && number.fract() == 0.0 && *number >= 0.0)
        .map(|number| number as usize)
}

/// The match rule a payload names: `fuzzy` without one, `None` for anything else.
fn match_rule(value: Option<&Value>) -> Option<SearchMatchRule> {
    match value {
        None => Some(SearchMatchRule::Fuzzy),
        Some(value) => value
            .as_str()
            .and_then(|_| serde_json::from_value(value.clone()).ok()),
    }
}

/// Answers `{ matches }`; any document open, read-only ones too.
pub fn search_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = &state.require_document()?.diagram;
    let query = payload.get("query").and_then(Value::as_str);
    let limit = whole_count(payload.get("limit"));
    let rule = match_rule(payload.get("match"));
    let (Some(query), Some(limit), Some(rule)) = (query, limit, rule) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "search needs a query, a limit of 0 or more and a match of fuzzy, contains or qualified",
        ));
    };
    Ok(json!({ "matches": search_document(document, query, limit, rule) }))
}
