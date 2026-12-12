//! The `core.wasm` stand-in of the wasm-bundle-size spike (#307, part 2). One wasm-bindgen
//! function, `handle_message`, takes a protocol request as JSON and answers with a response as
//! JSON (09-core-interface.md). Cargo features add one step each, so one crate builds every
//! step the spike measures:
//!
//! - no feature (step 0): `handle_message` returns its input, the runtime and glue cost alone;
//! - `steps-open` (step 1): the model and the envelope, `open`, `serialize` and `stats`;
//! - `steps-search` (step 2): `search`;
//! - `steps-export` (step 3): `export` of PostgreSQL SQL.

use wasm_bindgen::prelude::wasm_bindgen;

#[cfg(feature = "steps-open")]
pub mod envelope;
#[cfg(feature = "steps-open")]
pub mod model;
#[cfg(feature = "steps-search")]
pub mod search;
#[cfg(feature = "steps-export")]
pub mod sql_export;

#[cfg(not(feature = "steps-open"))]
#[wasm_bindgen]
pub fn handle_message(message_json: &str) -> String {
    message_json.to_owned()
}

#[cfg(feature = "steps-open")]
#[wasm_bindgen]
pub fn handle_message(message_json: &str) -> String {
    core_state::handle_message(message_json)
}

#[cfg(feature = "steps-open")]
mod core_state {
    use std::cell::RefCell;

    use serde::{Deserialize, Serialize};
    use serde_json::{Value, json};

    use crate::envelope::{ErrorCode, ProtocolError, RequestMessage, ResponseMessage};
    use crate::model::Diagram;

    /// The newest `format_version` the stand-in reads (`packages/file-format/src/format.ts`).
    const CURRENT_FORMAT_VERSION: u32 = 5;

    /// The open document and its revision, kept in WebAssembly memory between messages.
    #[derive(Default)]
    struct CoreState {
        document: Option<Diagram>,
        is_read_only: bool,
        revision: u64,
    }

    thread_local! {
        static CORE_STATE: RefCell<CoreState> = RefCell::new(CoreState::default());
    }

    /// `open`'s payload. The stand-in sends the file's text where the real core receives bytes.
    #[derive(Deserialize)]
    struct OpenPayload {
        bytes: String,
        #[serde(default)]
        format: Option<String>,
    }

    #[derive(Serialize)]
    struct OpenResult {
        document_id: String,
        warnings: Vec<String>,
        read_only: bool,
    }

    #[derive(Serialize)]
    struct StatsResult {
        wasm_memory_bytes: usize,
        tables: usize,
        columns: usize,
        relationships: usize,
        revision: u64,
    }

    #[derive(Serialize)]
    struct SerializeResult {
        bytes: String,
    }

    fn wasm_memory_bytes() -> usize {
        #[cfg(target_arch = "wasm32")]
        {
            core::arch::wasm32::memory_size(0) * 65536
        }
        #[cfg(not(target_arch = "wasm32"))]
        {
            0
        }
    }

    fn payload_of<Payload: for<'de> Deserialize<'de>>(
        payload: Value,
    ) -> Result<Payload, ProtocolError> {
        serde_json::from_value(payload)
            .map_err(|error| ProtocolError::new(ErrorCode::InvalidRequest, error.to_string()))
    }

    fn result_of(result: impl Serialize) -> Result<Value, ProtocolError> {
        serde_json::to_value(result)
            .map_err(|error| ProtocolError::new(ErrorCode::Internal, error.to_string()))
    }

    fn open_document(state: &mut CoreState, payload: Value) -> Result<Value, ProtocolError> {
        let payload: OpenPayload = payload_of(payload)?;
        if let Some(format) = &payload.format
            && format != "dbtablesketch"
        {
            return Err(ProtocolError::new(
                ErrorCode::Unsupported,
                format!("the core stand-in opens dbtablesketch files only, not {format}"),
            ));
        }
        let document: Diagram = serde_json::from_str(&payload.bytes).map_err(|error| {
            let mut problem = ProtocolError::new(ErrorCode::ParseError, error.to_string());
            problem.details = Some(json!({ "line": error.line(), "column": error.column() }));
            problem
        })?;
        if document.format != "dbtablesketch" {
            return Err(ProtocolError::new(
                ErrorCode::Unsupported,
                "not a DBTableSketch diagram",
            ));
        }
        let is_read_only = document.format_version > CURRENT_FORMAT_VERSION;
        let result = OpenResult {
            document_id: document.id.clone(),
            warnings: Vec::new(),
            read_only: is_read_only,
        };
        state.document = Some(document);
        state.is_read_only = is_read_only;
        state.revision = 0;
        result_of(result)
    }

    fn open_document_of(state: &CoreState) -> Result<&Diagram, ProtocolError> {
        state
            .document
            .as_ref()
            .ok_or_else(|| ProtocolError::new(ErrorCode::NoDocument, "no document is open"))
    }

    fn document_stats(state: &CoreState) -> Result<Value, ProtocolError> {
        let document = open_document_of(state)?;
        let tables = &document.schema.tables;
        result_of(StatsResult {
            wasm_memory_bytes: wasm_memory_bytes(),
            tables: tables.len(),
            columns: tables.iter().map(|table| table.columns.len()).sum(),
            relationships: document.schema.relationships.len(),
            revision: state.revision,
        })
    }

    fn serialize_document(state: &CoreState) -> Result<Value, ProtocolError> {
        let document = open_document_of(state)?;
        if state.is_read_only {
            return Err(ProtocolError::new(
                ErrorCode::Unsupported,
                "a diagram from a newer format version cannot be saved",
            ));
        }
        let bytes = serde_json::to_string_pretty(document)
            .map_err(|error| ProtocolError::new(ErrorCode::Internal, error.to_string()))?;
        result_of(SerializeResult { bytes })
    }

    #[cfg(feature = "steps-search")]
    fn search_document(state: &CoreState, payload: Value) -> Result<Value, ProtocolError> {
        use crate::search::{SearchPayload, SearchResult, search_document};
        let document = open_document_of(state)?;
        let payload: SearchPayload = payload_of(payload)?;
        let matches = search_document(
            document,
            &payload.query,
            payload.limit,
            payload.match_rule.unwrap_or_default(),
        );
        result_of(SearchResult { matches })
    }

    #[cfg(feature = "steps-export")]
    fn export_document(state: &CoreState, payload: Value) -> Result<Value, ProtocolError> {
        use crate::sql_export::{ExportPayload, export_document};
        let document = open_document_of(state)?;
        let payload: ExportPayload = payload_of(payload)?;
        result_of(export_document(document, &payload)?)
    }

    fn answer(state: &mut CoreState, request: RequestMessage) -> Result<Value, ProtocolError> {
        match request.request_type.as_str() {
            "open" => open_document(state, request.payload),
            "stats" => document_stats(state),
            "serialize" => serialize_document(state),
            #[cfg(feature = "steps-search")]
            "search" => search_document(state, request.payload),
            #[cfg(feature = "steps-export")]
            "export" => export_document(state, request.payload),
            other => Err(ProtocolError::new(
                ErrorCode::InvalidRequest,
                format!("unknown request {other}"),
            )),
        }
    }

    pub fn handle_message(message_json: &str) -> String {
        let response = match serde_json::from_str::<RequestMessage>(message_json) {
            Err(error) => ResponseMessage::failed(
                0.0,
                ProtocolError::new(ErrorCode::InvalidRequest, error.to_string()),
            ),
            Ok(request) => CORE_STATE.with_borrow_mut(|state| {
                let id = request.id;
                match answer(state, request) {
                    Ok(result) => ResponseMessage::answered(id, state.revision, result),
                    Err(error) => ResponseMessage::failed(id, error),
                }
            }),
        };
        serde_json::to_string(&response).unwrap_or_else(|_| {
            "{\"v\":1,\"id\":0,\"ok\":false,\"error\":{\"code\":\"internal\",\"message\":\"response not written\"}}".to_owned()
        })
    }
}
