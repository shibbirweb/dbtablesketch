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
//!
//! A statement can crash the module (a stack overflow on a long chain of one operator, CR-04.7).
//! The worker watches which statement each parse reads (`watchStatements`), and the next attempt
//! on a fresh instance names it in the request's `failed_statements`
//! (`[{ "index": <n>, "reason": <text> }]`), so the parse reports it as a statement it could not
//! read and goes on without reading it.

use dbtablesketch_core::import::{
    FailedStatement, ImportInput, ImportParse, ImportStep, ParsedImport, StatementWatch,
    importer_for, text_of,
};
use dbtablesketch_core::jobs::WorkSlice;
use dbtablesketch_core::model::Dialect;
use dbtablesketch_core::protocol::{CoreFailure, ErrorCode, javascript_text};
use serde_json::{Map, Value, json};
use wasm_bindgen::prelude::wasm_bindgen;

use crate::environment::BrowserEnvironment;

#[wasm_bindgen(typescript_custom_section)]
const STATEMENT_WATCH_TYPE: &str = r#"
/** Hears which statement a parse reads (`WasmImportParser.watchStatements`). */
export interface StatementWatch {
  /** The parse starts reading the statement at `index`, counted from 0. */
  statementStarts(index: number): void;
  /** The parse has read the statement it last started. */
  statementEnds(): void;
}
"#;

#[wasm_bindgen]
extern "C" {
    /// The import worker's `StatementWatch` object.
    #[wasm_bindgen(typescript_type = "StatementWatch")]
    #[derive(Debug)]
    pub type JavaScriptStatementWatch;

    #[wasm_bindgen(method, js_name = statementStarts)]
    fn statement_starts(this: &JavaScriptStatementWatch, index: u32);

    #[wasm_bindgen(method, js_name = statementEnds)]
    fn statement_ends(this: &JavaScriptStatementWatch);
}

impl StatementWatch for JavaScriptStatementWatch {
    fn statement_starts(&mut self, index: u64) {
        JavaScriptStatementWatch::statement_starts(self, u32::try_from(index).unwrap_or(u32::MAX));
    }

    fn statement_ends(&mut self) {
        JavaScriptStatementWatch::statement_ends(self);
    }
}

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
            environment: BrowserEnvironment::default(),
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
                    Ok(ImportStep::Finished(parsed)) => return finished_step_text(&parsed),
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

    /// Tells `watch` each statement the parse starts and ends reading, so the import worker
    /// knows which one crashed the module (CR-04.7).
    #[wasm_bindgen(js_name = watchStatements)]
    pub fn watch_statements(&mut self, watch: JavaScriptStatementWatch) {
        if let ParserState::Parsing(parse) = &mut self.state {
            parse.watch_statements(Box::new(watch));
        }
    }
}

/// Starts the parse a request asks for, with the importer of its format.
/// The `finished` step written straight to text: the parsed import of a 1 MiB file is about
/// 6 MB of JSON, and a JSON value of it first took about as long as writing the text.
fn finished_step_text(parsed: &ParsedImport) -> String {
    match serde_json::to_string(parsed) {
        Ok(parsed_text) => {
            let mut step = String::with_capacity(parsed_text.len() + 13);
            step.push_str("{\"finished\":");
            step.push_str(&parsed_text);
            step.push('}');
            step
        }
        Err(error) => json!({ "failed": CoreFailure::new(
            ErrorCode::Internal,
            format!("The parsed import could not be written: {error}"),
        ) })
        .to_string(),
    }
}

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
        failed_statements: failed_statements_in(&request)?,
    }))
}

/// The request's `failed_statements`, each `{ "index": <n>, "reason": <text> }`; none when the
/// field is missing or `null`.
fn failed_statements_in(request: &Value) -> Result<Vec<FailedStatement>, CoreFailure> {
    let Some(failed_statements) = request
        .get("failed_statements")
        .filter(|value| !value.is_null())
    else {
        return Ok(Vec::new());
    };
    let unreadable = || {
        CoreFailure::new(
            ErrorCode::InvalidRequest,
            format!(
                "failed_statements must be a list of {{ index, reason }}, not {}",
                javascript_text(Some(failed_statements))
            ),
        )
    };
    failed_statements
        .as_array()
        .ok_or_else(unreadable)?
        .iter()
        .map(|failed| failed_statement_from(failed).ok_or_else(unreadable))
        .collect()
}

/// One `{ "index": <n>, "reason": <text> }`, or `None` when it is not one.
fn failed_statement_from(failed: &Value) -> Option<FailedStatement> {
    Some(FailedStatement {
        index: failed.get("index")?.as_u64()?,
        reason: failed.get("reason")?.as_str()?.to_string(),
    })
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
