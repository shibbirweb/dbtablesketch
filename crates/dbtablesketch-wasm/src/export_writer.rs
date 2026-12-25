//! The exports in `export.wasm` (D11): SQL, Markdown for AI, Laravel migrations, Laravel
//! Blueprint and AdonisJS migrations. `core.wasm` checks an `export` of such a format
//! and hands out its request with the open document (`takeExportRequest`); the import worker calls
//! `WasmExportWriter.write` with both, and hands the answer to `deliverExportResult` or
//! `deliverExportFailure`. The export is written in one call.

use dbtablesketch_core::export::{FILE_EXPORTERS, WrittenExport, write_export};
use dbtablesketch_core::file_format::read_written_document;
use dbtablesketch_core::protocol::{CoreFailure, ErrorCode, javascript_text};
use serde_json::{Map, Value, json};
use wasm_bindgen::prelude::wasm_bindgen;

/// What an export ended with: the written file, or `failureJson` with the other fields empty.
#[wasm_bindgen]
#[derive(Debug)]
pub struct WasmExportAnswer {
    written: WrittenExport,
    failure_json: Option<String>,
}

#[wasm_bindgen]
impl WasmExportAnswer {
    /// The suggested file name.
    #[wasm_bindgen(getter)]
    pub fn filename(&self) -> String {
        self.written.filename.clone()
    }

    /// The media type of the bytes.
    #[wasm_bindgen(getter)]
    pub fn mime(&self) -> String {
        self.written.mime.clone()
    }

    /// The file's bytes.
    #[wasm_bindgen(getter)]
    pub fn bytes(&self) -> Vec<u8> {
        self.written.bytes.clone()
    }

    /// The failure as JSON text (`{ code, message, details? }`); undefined for a written file.
    #[wasm_bindgen(getter, js_name = failureJson)]
    pub fn failure_json(&self) -> Option<String> {
        self.failure_json.clone()
    }
}

/// Writes the exports `core.wasm` leaves to this module.
#[wasm_bindgen]
#[derive(Debug)]
pub struct WasmExportWriter;

#[wasm_bindgen]
impl WasmExportWriter {
    /// Writes the export a request from `core.wasm` asks for (its JSON text, with `format`,
    /// `scope`, `options` and `exported_at`) of the diagram in `document_bytes`, the file's JSON.
    pub fn write(request_json: &str, document_bytes: &[u8]) -> WasmExportAnswer {
        match write_requested_export(request_json, document_bytes) {
            Ok(written) => WasmExportAnswer {
                written,
                failure_json: None,
            },
            Err(failure) => WasmExportAnswer {
                written: WrittenExport {
                    filename: String::new(),
                    mime: String::new(),
                    bytes: Vec::new(),
                },
                failure_json: Some(json!(failure).to_string()),
            },
        }
    }
}

fn write_requested_export(
    request_json: &str,
    document_bytes: &[u8],
) -> Result<WrittenExport, CoreFailure> {
    let request: Value = serde_json::from_str(request_json)
        .map_err(|error| unreadable(&format!("The export request is not JSON: {error}")))?;
    let format = request.get("format");
    let exporter = FILE_EXPORTERS
        .iter()
        .copied()
        .find(|exporter| format.and_then(Value::as_str) == Some(exporter.format()))
        .ok_or_else(|| {
            CoreFailure::with_details(
                ErrorCode::Unsupported,
                format!("This core cannot export {} yet", javascript_text(format)),
                Map::from_iter([("format".to_string(), format.cloned().unwrap_or(Value::Null))]),
            )
        })?;
    let options = request
        .get("options")
        .and_then(Value::as_object)
        .ok_or_else(|| unreadable("export options must be an object"))?;
    let exported_at = request
        .get("exported_at")
        .and_then(Value::as_u64)
        .ok_or_else(|| unreadable("The export request has no time"))?;
    // The open document as `core.wasm` holds it, a read-only one of a newer version included, so
    // it is read as it is, without the checks and upgrades of opening a file.
    let document = read_written_document(document_bytes).map_err(|error| {
        CoreFailure::new(
            ErrorCode::Internal,
            format!("The diagram to export could not be read: {error}"),
        )
    })?;
    write_export(
        exporter,
        &document,
        request.get("scope"),
        options,
        exported_at,
    )
}

fn unreadable(message: &str) -> CoreFailure {
    CoreFailure::new(ErrorCode::InvalidRequest, message)
}
