//! The SQL formatter of `import.wasm` (TL-01, D3 of `04-decisions.md`): it is built over
//! sqlparser's tokenizer, which only this module has. `core.wasm` checks a `sql.format` and hands
//! it out (`takeSqlFormatRequest`); the import worker calls `WasmSqlFormatter.format` with it and
//! hands the answer to `deliverSqlFormatResult` or `deliverSqlFormatFailure`. The text is
//! formatted in one call.

use dbtablesketch_core::protocol::{CoreFailure, ErrorCode};
use dbtablesketch_core::sql_format::{SqlToFormat, format_sql};
use serde_json::{Map, Value, json};
use wasm_bindgen::prelude::wasm_bindgen;

/// What a formatting ended with: the text, or `failureJson` with an empty text.
#[wasm_bindgen]
#[derive(Debug)]
pub struct WasmSqlFormatAnswer {
    text: String,
    failure_json: Option<String>,
}

#[wasm_bindgen]
impl WasmSqlFormatAnswer {
    /// The formatted SQL.
    #[wasm_bindgen(getter)]
    pub fn text(&self) -> String {
        self.text.clone()
    }

    /// The failure as JSON text (`{ code, message, details? }`); undefined for a formatted text.
    #[wasm_bindgen(getter, js_name = failureJson)]
    pub fn failure_json(&self) -> Option<String> {
        self.failure_json.clone()
    }
}

/// Formats the SQL `core.wasm` leaves to this module.
#[wasm_bindgen]
#[derive(Debug)]
pub struct WasmSqlFormatter;

#[wasm_bindgen]
impl WasmSqlFormatter {
    /// Formats what a request from `core.wasm` asks for (its JSON text, with `text`, `dialect` and
    /// `options`).
    pub fn format(request_json: &str) -> WasmSqlFormatAnswer {
        match format_requested(request_json) {
            Ok(text) => WasmSqlFormatAnswer {
                text,
                failure_json: None,
            },
            Err(failure) => WasmSqlFormatAnswer {
                text: String::new(),
                failure_json: Some(json!(failure).to_string()),
            },
        }
    }
}

fn format_requested(request_json: &str) -> Result<String, CoreFailure> {
    let request: Map<String, Value> = serde_json::from_str(request_json).map_err(|error| {
        CoreFailure::new(
            ErrorCode::InvalidRequest,
            format!("The formatting request is not a JSON object: {error}"),
        )
    })?;
    format_sql(&SqlToFormat::read(&request)?)
}
