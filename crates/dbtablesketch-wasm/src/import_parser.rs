//! `import.wasm`'s one export (D1 of the rust-core-wasm plan): the import parsers, run in their
//! own import worker so a parse that never returns costs only that worker. The worker takes a
//! parse request from `core.wasm` (`takeImportParseRequests`), makes a parser with it and the
//! request's bytes, and calls `advance` until the parse ends, handing each step to `core.wasm`:
//!
//! - `{ "working": { "done": <n>, "total": <n> } }` to `deliverImportProgress`,
//! - `{ "finished": <ParsedImport> }` to `deliverImportResult`,
//! - `{ "failed": <CoreFailure> }` to `deliverImportFailure`.
//!
//! Each `advance` reads for about 20 ms (the core's slice, on the worker's `Date.now`), so the
//! worker can stop a parse between slices.

use dbtablesketch_core::import::{ImportInput, ImportParse, ImportStep, importer_for, text_of};
use dbtablesketch_core::jobs::WorkSlice;
use dbtablesketch_core::model::Dialect;
use dbtablesketch_core::protocol::{CoreFailure, ErrorCode, javascript_text};
use serde_json::{Map, Value, json};
use wasm_bindgen::prelude::wasm_bindgen;

use crate::environment::BrowserEnvironment;

/// Where a parser is.
#[derive(Debug)]
enum ParserState {
    /// Reading the input.
    Parsing(Box<dyn ImportParse>),
    /// The request could not start a parse; the next `advance` reports why.
    Refused(CoreFailure),
    /// The parse finished or failed.
    Ended,
}

/// One parse of one input in `import.wasm`.
#[wasm_bindgen]
#[derive(Debug)]
pub struct WasmImportParser {
    state: ParserState,
    environment: BrowserEnvironment,
}

#[wasm_bindgen]
impl WasmImportParser {
    /// A parser for one parse request from `core.wasm` (its JSON text as given, with `format`,
    /// `dialect` and `diagram_dialect`) and the request's bytes. A format this module lacks or a
    /// dialect it does not know makes the first `advance` fail.
    #[wasm_bindgen(constructor)]
    pub fn new(parse_request_json: &str, bytes: Vec<u8>) -> WasmImportParser {
        let state = match start_parse(parse_request_json, bytes) {
            Ok(parse) => ParserState::Parsing(parse),
            Err(failure) => ParserState::Refused(failure),
        };
        WasmImportParser {
            state,
            environment: BrowserEnvironment,
        }
    }

    /// Reads for one slice of about 20 ms and returns the step as JSON text: `working`,
    /// `finished` or `failed` (see the module's documentation). After `finished` or `failed`
    /// every call fails as `internal`.
    pub fn advance(&mut self) -> String {
        let step = match std::mem::replace(&mut self.state, ParserState::Ended) {
            ParserState::Parsing(mut parse) => {
                match parse.advance(&mut WorkSlice::new(&mut self.environment)) {
                    Ok(ImportStep::Working { done, total }) => {
                        self.state = ParserState::Parsing(parse);
                        json!({ "working": { "done": done, "total": total } })
                    }
                    Ok(ImportStep::Finished(parsed)) => json!({ "finished": parsed }),
                    Err(failure) => json!({ "failed": failure }),
                }
            }
            ParserState::Refused(failure) => json!({ "failed": failure }),
            ParserState::Ended => json!({ "failed": CoreFailure::new(
                ErrorCode::Internal,
                "This parse has already ended",
            ) }),
        };
        step.to_string()
    }
}

/// Starts the parse a request asks for, with the importer of its format.
fn start_parse(
    parse_request_json: &str,
    bytes: Vec<u8>,
) -> Result<Box<dyn ImportParse>, CoreFailure> {
    let request: Value = serde_json::from_str(parse_request_json).map_err(|error| {
        CoreFailure::new(
            ErrorCode::InvalidRequest,
            format!("The parse request is not JSON: {error}"),
        )
    })?;
    let format = request.get("format");
    let importer = format
        .and_then(Value::as_str)
        .and_then(importer_for)
        .ok_or_else(|| {
            CoreFailure::with_details(
                ErrorCode::Unsupported,
                format!("This core cannot import {} yet", javascript_text(format)),
                Map::from_iter([("format".to_string(), format.cloned().unwrap_or(Value::Null))]),
            )
        })?;
    Ok(importer.start(ImportInput {
        text: text_of(&bytes),
        bytes,
        dialect: dialect_in(&request, "dialect")?,
        diagram_dialect: dialect_in(&request, "diagram_dialect")?,
    }))
}

/// The dialect a request names in `field`; `None` when it is missing or `null`.
fn dialect_in(request: &Value, field: &str) -> Result<Option<Dialect>, CoreFailure> {
    match request.get(field) {
        None | Some(Value::Null) => Ok(None),
        Some(value) => serde_json::from_value(value.clone())
            .map(Some)
            .map_err(|_| {
                CoreFailure::new(
                    ErrorCode::InvalidRequest,
                    format!("Unknown dialect {}", javascript_text(Some(value))),
                )
            }),
    }
}
