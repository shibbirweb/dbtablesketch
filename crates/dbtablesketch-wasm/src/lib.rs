//! The DBTableSketch core as WebAssembly (CR-04, decisions D10 and D11). One crate, four
//! builds with `[profile.wasm-release]` and the `wasm-bindgen` CLI (`scripts/build-wasm.ts`):
//!
//! - `core.wasm` without features (the document and every request) exports `WasmCore`;
//! - `import.wasm` with `import` (the import parsers and the SQL formatter) exports only
//!   `WasmImportParser` (`import_parser.rs`) and `WasmSqlFormatter` (`sql_formatter.rs`);
//! - `dbml.wasm` with `dbml-import` (the DBML parser) exports only `WasmImportParser`;
//! - `export.wasm` with `export` (SQL, Markdown for AI, Laravel, Blueprint) exports only `WasmExportWriter`
//!   (`export_writer.rs`).
//!
//! The last three run in their own import worker (D1 of the rust-core-wasm plan).
//!
//! `WasmCore`'s entry points mirror `dbtablesketch_core::Core`, for the core's worker to call:
//!
//! - `new WasmCore(appVersion)`
//! - `handleMessage(messageJson, bytes, byteLengths)`: one request as JSON text, with its file
//!   bytes beside it (`bytes.rs`: every `ArrayBuffer` in the message is `{ "$bytes": <index> }`,
//!   `bytes` holds the buffers one after another and `byteLengths` the length of each).
//! - `hasPendingWork()` and `runPendingWork()`: a running job (`import.parse`), one slice of
//!   about 20 ms per call.
//! - `WasmCore.memoryBytes()`: the module's linear memory in bytes.
//! - `takeImportParseRequests()`: the parses to run in `import.wasm` (or `dbml.wasm`), a JSON array of
//!   `{ job_id, request_id, format, dialect, diagram_dialect }`; each parse reads the bytes of the
//!   request `request_id` names, which the worker still holds.
//! - `deliverImportProgress(jobId, done, total)`, `deliverImportResult(jobId, parsedJson)` and
//!   `deliverImportFailure(jobId, failureJson)`: a parse's steps from `import.wasm`, which the
//!   next `runPendingWork` calls turn into `progress` events and the request's answer.
//! - `takeExportRequest()`: the next export to write in `export.wasm`, an
//!   `OutsideExport` with `requestJson` (`{ job_id, request_id, format, scope, options,
//!   exported_at }`) and `documentBytes`, or undefined.
//! - `deliverExportResult(jobId, filename, mime, bytes)` and `deliverExportFailure(jobId,
//!   failureJson)`: that export's answer, which the next `runPendingWork` call sends.
//! - `takeSqlFormatRequest()`: the next SQL to format in `import.wasm`, as JSON text
//!   (`{ job_id, request_id, text, dialect, options }`), or undefined.
//! - `deliverSqlFormatResult(jobId, text)` and `deliverSqlFormatFailure(jobId, failureJson)`:
//!   its answer, which the next `runPendingWork` call sends.
//!
//! `handleMessage` and `runPendingWork` return `OutgoingMessages`: `messagesJson`, a JSON array
//! of the messages in order, with their bytes the same way in `bytes` and `byteLengths`.

pub mod bytes;
pub mod environment;
#[cfg(feature = "export")]
pub mod export_writer;
#[cfg(feature = "import-parsers")]
pub mod import_parser;
#[cfg(feature = "import")]
pub mod sql_formatter;

#[cfg(not(feature = "outside-module"))]
use dbtablesketch_core::Core;
#[cfg(not(feature = "outside-module"))]
use dbtablesketch_core::export::WrittenExport;
#[cfg(not(feature = "outside-module"))]
use dbtablesketch_core::jobs::OutsideExportRequest;
#[cfg(not(feature = "outside-module"))]
use dbtablesketch_core::protocol::{CoreFailure, ErrorCode};
#[cfg(not(feature = "outside-module"))]
use serde_json::Value;
#[cfg(not(feature = "outside-module"))]
use wasm_bindgen::prelude::wasm_bindgen;

#[cfg(not(feature = "outside-module"))]
use crate::bytes::{OutgoingBytes, insert_incoming_bytes, take_outgoing_bytes};
#[cfg(not(feature = "outside-module"))]
use crate::environment::BrowserEnvironment;

/// The bytes in one WebAssembly memory page.
#[cfg(not(feature = "outside-module"))]
const MEMORY_PAGE_BYTES: usize = 65_536;

/// The messages one call caused, as JSON text, with the bytes they hold beside it.
#[cfg(not(feature = "outside-module"))]
#[wasm_bindgen]
#[derive(Debug)]
pub struct OutgoingMessages {
    messages_json: String,
    outgoing_bytes: OutgoingBytes,
}

#[cfg(not(feature = "outside-module"))]
#[wasm_bindgen]
impl OutgoingMessages {
    /// The messages as a JSON array, in the order they happened.
    #[wasm_bindgen(getter, js_name = messagesJson)]
    pub fn messages_json(&self) -> String {
        self.messages_json.clone()
    }

    /// Every buffer the messages hold, one after another.
    #[wasm_bindgen(getter)]
    pub fn bytes(&self) -> Vec<u8> {
        self.outgoing_bytes.bytes.clone()
    }

    /// The length of each buffer, in order of its `{ "$bytes": <index> }`.
    #[wasm_bindgen(getter, js_name = byteLengths)]
    pub fn byte_lengths(&self) -> Vec<u32> {
        self.outgoing_bytes.byte_lengths.clone()
    }
}

#[cfg(not(feature = "outside-module"))]
impl OutgoingMessages {
    fn from_messages(mut messages: Vec<Value>) -> Self {
        let outgoing_bytes = take_outgoing_bytes(&mut messages);
        Self {
            messages_json: Value::Array(messages).to_string(),
            outgoing_bytes,
        }
    }
}

/// An export for the worker to have written in `export.wasm`.
#[cfg(not(feature = "outside-module"))]
#[wasm_bindgen]
#[derive(Debug)]
pub struct OutsideExport {
    export: OutsideExportRequest,
}

#[cfg(not(feature = "outside-module"))]
#[wasm_bindgen]
impl OutsideExport {
    /// The request as JSON text.
    #[wasm_bindgen(getter, js_name = requestJson)]
    pub fn request_json(&self) -> String {
        self.export.request.to_string()
    }

    /// The open document as its file's JSON, compact.
    #[wasm_bindgen(getter, js_name = documentBytes)]
    pub fn document_bytes(&self) -> Vec<u8> {
        self.export.document_bytes.clone()
    }
}

/// The failure a module beside the core ended with, read from its JSON text, or `internal` when it cannot be.
#[cfg(not(feature = "outside-module"))]
fn failure_from(failure_json: &str) -> CoreFailure {
    serde_json::from_str::<CoreFailure>(failure_json).unwrap_or_else(|error| {
        CoreFailure::new(
            ErrorCode::Internal,
            format!("The import worker's failure could not be read: {error}"),
        )
    })
}

/// One core instance with its document, for the worker.
#[cfg(not(feature = "outside-module"))]
#[wasm_bindgen]
#[derive(Debug)]
pub struct WasmCore {
    core: Core,
    environment: BrowserEnvironment,
}

#[cfg(not(feature = "outside-module"))]
#[wasm_bindgen]
impl WasmCore {
    /// A core with no document open; `app_version` goes into `meta.app_version`.
    #[wasm_bindgen(constructor)]
    pub fn new(app_version: String) -> WasmCore {
        WasmCore {
            core: Core::new(app_version),
            environment: BrowserEnvironment::default(),
        }
    }

    /// Handles one request: its JSON text and its file bytes (see the crate's documentation).
    /// Text that is not JSON reaches the core as `null`, which it logs and drops, as the native
    /// harness does.
    #[wasm_bindgen(js_name = handleMessage)]
    pub fn handle_message(
        &mut self,
        message_json: &str,
        bytes: &[u8],
        byte_lengths: &[u32],
    ) -> OutgoingMessages {
        let mut message = serde_json::from_str(message_json).unwrap_or(Value::Null);
        insert_incoming_bytes(&mut message, bytes, byte_lengths);
        OutgoingMessages::from_messages(self.core.handle_message(&message, &mut self.environment))
    }

    /// Whether a job is running, so the worker should call `runPendingWork` when idle.
    #[wasm_bindgen(js_name = hasPendingWork)]
    pub fn has_pending_work(&self) -> bool {
        self.core.has_pending_work()
    }

    /// Advances the oldest running job with work by one slice and returns the messages it caused.
    #[wasm_bindgen(js_name = runPendingWork)]
    pub fn run_pending_work(&mut self) -> OutgoingMessages {
        OutgoingMessages::from_messages(self.core.run_pending_work(&mut self.environment))
    }

    /// The parses the worker must run in `import.wasm`, each given out once, as a JSON array of
    /// `{ job_id, request_id, format, dialect, diagram_dialect }` (`[]` when there are none).
    /// Ask after every `handleMessage`: an `import.parse` or `open` of SQL starts one.
    #[wasm_bindgen(js_name = takeImportParseRequests)]
    pub fn take_import_parse_requests(&mut self) -> String {
        Value::Array(self.core.take_import_parse_requests()).to_string()
    }

    /// A parse's progress from `import.wasm`; false when no job `job_id` waits for a parse.
    #[wasm_bindgen(js_name = deliverImportProgress)]
    pub fn deliver_import_progress(&mut self, job_id: &str, done: f64, total: f64) -> bool {
        // Statement counts from `import.wasm`, whole numbers well inside `u64`.
        self.core
            .deliver_import_progress(job_id, done.max(0.0) as u64, total.max(0.0) as u64)
    }

    /// A parse's result from `import.wasm`: the parsed import as JSON text. Text that does not
    /// read as a parsed import fails the request as `internal`. False when no job `job_id`
    /// waits for a parse (it was cancelled, for example), and the result is dropped.
    #[wasm_bindgen(js_name = deliverImportResult)]
    pub fn deliver_import_result(&mut self, job_id: &str, parsed_json: &str) -> bool {
        self.core
            .deliver_import_result_text(job_id, parsed_json.to_string())
    }

    /// The failure a parse ended with in `import.wasm`, as JSON text (`{ code, message,
    /// details? }`); the request fails with it, or as `internal` when it cannot be read. False
    /// when no job `job_id` waits for a parse.
    #[wasm_bindgen(js_name = deliverImportFailure)]
    pub fn deliver_import_failure(&mut self, job_id: &str, failure_json: &str) -> bool {
        self.core
            .deliver_import_failure(job_id, failure_from(failure_json))
    }

    /// The next export the worker must have written in `export.wasm`, each given out
    /// once; undefined when there is none. Ask after every `handleMessage`.
    #[wasm_bindgen(js_name = takeExportRequest)]
    pub fn take_export_request(&mut self) -> Option<OutsideExport> {
        let export = self.core.take_export_request()?;
        Some(OutsideExport { export })
    }

    /// An export written in `export.wasm`; false when no job `job_id` waits for one (it was
    /// cancelled, for example), and the export is dropped.
    #[wasm_bindgen(js_name = deliverExportResult)]
    pub fn deliver_export_result(
        &mut self,
        job_id: &str,
        filename: String,
        mime: String,
        bytes: Vec<u8>,
    ) -> bool {
        let written = WrittenExport {
            filename,
            mime,
            bytes,
        };
        self.core.deliver_export_result(job_id, written)
    }

    /// The failure an export ended with in `export.wasm`, as JSON text, read as a parse's is.
    /// False when no job `job_id` waits for an export.
    #[wasm_bindgen(js_name = deliverExportFailure)]
    pub fn deliver_export_failure(&mut self, job_id: &str, failure_json: &str) -> bool {
        self.core
            .deliver_export_failure(job_id, failure_from(failure_json))
    }

    /// The next SQL the worker must have formatted in `import.wasm`, as JSON text, each given out
    /// once; undefined when there is none. Ask after every `handleMessage`.
    #[wasm_bindgen(js_name = takeSqlFormatRequest)]
    pub fn take_sql_format_request(&mut self) -> Option<String> {
        self.core
            .take_sql_format_request()
            .map(|request| request.to_string())
    }

    /// SQL formatted in `import.wasm`; false when no job `job_id` waits for it (it was cancelled,
    /// for example), and the text is dropped.
    #[wasm_bindgen(js_name = deliverSqlFormatResult)]
    pub fn deliver_sql_format_result(&mut self, job_id: &str, formatted_text: String) -> bool {
        self.core.deliver_sql_format_result(job_id, formatted_text)
    }

    /// The failure the formatting ended with in `import.wasm`, as JSON text, read as a parse's is.
    /// False when no job `job_id` waits for it.
    #[wasm_bindgen(js_name = deliverSqlFormatFailure)]
    pub fn deliver_sql_format_failure(&mut self, job_id: &str, failure_json: &str) -> bool {
        self.core
            .deliver_sql_format_failure(job_id, failure_from(failure_json))
    }

    /// The module's linear memory in bytes (for the memory panel, CR-04.11); 0 outside
    /// WebAssembly.
    #[wasm_bindgen(js_name = memoryBytes)]
    pub fn memory_bytes() -> f64 {
        #[cfg(target_arch = "wasm32")]
        let pages = core::arch::wasm32::memory_size(0);
        #[cfg(not(target_arch = "wasm32"))]
        let pages = 0_usize;
        (pages * MEMORY_PAGE_BYTES) as f64
    }
}
