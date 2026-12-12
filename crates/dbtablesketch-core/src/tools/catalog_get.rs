//! `catalog.get` (`09-core-interface.md`, Tools): a dialect's column types and the functions its
//! default values may call. It needs no open document.

use serde_json::{Map, Value, json};

use crate::core::CoreEnvironment;
use crate::model::Dialect;
use crate::protocol::{CoreFailure, ErrorCode};
use crate::session::CoreState;
use crate::type_catalog::type_catalog;

pub(super) fn catalog_get_request(
    payload: &Map<String, Value>,
    _state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let dialect = payload
        .get("dialect")
        .filter(|dialect| dialect.is_string())
        .and_then(|dialect| serde_json::from_value::<Dialect>(dialect.clone()).ok())
        .ok_or_else(|| {
            CoreFailure::new(
                ErrorCode::InvalidRequest,
                format!("dialect must be one of {}", dialect_names().join(", ")),
            )
        })?;
    Ok(json!(type_catalog(dialect)))
}

/// Every dialect's name as the protocol writes it.
fn dialect_names() -> Vec<String> {
    Dialect::ALL
        .iter()
        .map(|dialect| json!(dialect).as_str().unwrap_or_default().to_owned())
        .collect()
}
