//! The reader of code mode (`WasmCodeReader`), in `dbml.wasm`: the import worker keeps one for the
//! open diagram, and it keeps its last good reading, so an edit sends no schema. It takes what
//! `core.wasm` gives (`takeCodeReading`) and answers with JSON text:
//!
//! - `"needs_schema"` or `{ "read": <CodeReading> }`, for `deliverCodeReading`,
//! - `{ "failed": <CoreFailure> }`, whose failure goes to `deliverCodeReadingFailure`.

use dbtablesketch_core::code_mode::CodeReader;
use dbtablesketch_core::core::CoreEnvironment;
use dbtablesketch_core::protocol::{CoreFailure, ErrorCode};
use serde_json::json;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::environment::BrowserEnvironment;

/// Reads the DBML text of code mode.
#[wasm_bindgen]
#[derive(Debug, Default)]
pub struct WasmCodeReader {
    reader: CodeReader,
    environment: BrowserEnvironment,
}

#[wasm_bindgen]
impl WasmCodeReader {
    /// A reader that has read nothing.
    #[wasm_bindgen(constructor)]
    pub fn new() -> WasmCodeReader {
        Self::default()
    }

    /// Frees what the last text was read with; call it once the answer is sent.
    pub fn tidy(&mut self) {
        self.reader.tidy();
    }

    /// Reads `text` as the request says; `schema_json` is the document's schema when the request
    /// names no previous reading.
    pub fn read(&mut self, request_json: &str, text: &str, schema_json: Option<String>) -> String {
        let environment = &mut self.environment;
        serde_json::from_str(request_json)
            .and_then(|request| {
                let answer = self
                    .reader
                    .read(request, text, schema_json.as_deref(), &mut || {
                        environment.new_id()
                    });
                match answer {
                    Ok(answer) => serde_json::to_string(&answer),
                    Err(failure) => Ok(json!({ "failed": failure }).to_string()),
                }
            })
            .unwrap_or_else(|error| {
                let failure = CoreFailure::new(
                    ErrorCode::Internal,
                    format!("The code could not be read: {error}"),
                );
                json!({ "failed": failure }).to_string()
            })
    }
}
