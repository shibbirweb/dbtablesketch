//! The `export` request (`09-core-interface.md`, Export; `export-requests.ts`): the scope is cut
//! first (EX-01.2), then the format's exporter writes it. Read-only diagrams export too
//! (CR-06.3). The output travels as bytes: a text as UTF-8, several files as one zip. Without the
//! `file-exports` feature only our own file and DBML are written here; an export of another format
//! is checked here and written outside the core (`outside_export.rs`).

use serde_json::{Map, Value, json};

#[cfg(not(feature = "file-exports"))]
use super::outside_export::start_outside_export;
#[cfg(feature = "file-exports")]
use super::zip_file::{ZIP_MIME_TYPE, zip_of};
use super::{
    EXPORT_FORMATS, ExportContent, ExportInput, ExportOutput, Exporter, exporter_for,
    scoped_document,
};
use crate::core::{CoreEnvironment, RequestHandler};
#[cfg(not(feature = "file-exports"))]
use crate::file_format::write_compact_json;
use crate::model::Diagram;
use crate::protocol::{Bytes, CoreFailure, ErrorCode, javascript_text};
use crate::session::CoreState;

/// The export requests by name, for the core's request registry.
pub const EXPORT_REQUESTS: [(&str, RequestHandler); 1] = [("export", export_request)];

/// An export as it leaves the core: the answer to `export`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WrittenExport {
    /// The suggested file name.
    pub filename: String,
    /// The media type of the bytes.
    pub mime: String,
    /// The bytes of the text, or of a zip of the files.
    pub bytes: Vec<u8>,
}

impl WrittenExport {
    /// The request's result as JSON.
    pub fn into_json(self) -> Value {
        json!({
            "filename": self.filename,
            "mime": self.mime,
            "bytes": Bytes(self.bytes).into_json(),
        })
    }
}

/// Cuts `document` to `scope` and writes it with `exporter`.
pub fn write_export(
    exporter: &dyn Exporter,
    document: &Diagram,
    scope: Option<&Value>,
    options: &Map<String, Value>,
    exported_at: u64,
) -> Result<WrittenExport, CoreFailure> {
    let scoped = scoped_document(document, scope)?;
    let output = exporter.write(&ExportInput {
        document: &scoped,
        whole_document: document,
        options,
        exported_at,
    })?;
    written_export(output, exported_at)
}

fn export_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.require_document()?;
    let format = payload.get("format");
    // Our own file has the DBML text in it, and a DBML file is that text (CM-10.1).
    if matches!(format.and_then(Value::as_str), Some("json" | "dbml")) && state.code.wait_for_text()
    {
        return Ok(Value::Null);
    }
    let document = &state.require_document()?.diagram;
    let Some(format_name) = format
        .and_then(Value::as_str)
        .filter(|name| EXPORT_FORMATS.contains(name))
    else {
        let mut details = Map::new();
        if let Some(format) = format {
            details.insert("format".to_owned(), format.clone());
        }
        return Err(CoreFailure::with_details(
            ErrorCode::Unsupported,
            format!("This core cannot export {} yet", javascript_text(format)),
            details,
        ));
    };
    let no_options = Map::new();
    let options = match payload.get("options") {
        None | Some(Value::Null) => &no_options,
        Some(Value::Object(options)) => options,
        Some(_) => {
            return Err(CoreFailure::new(
                ErrorCode::InvalidRequest,
                "export options must be an object",
            ));
        }
    };
    let scope = payload.get("scope");
    let exported_at = environment.now_milliseconds();
    if let Some(exporter) = exporter_for(format_name) {
        return write_export(exporter, document, scope, options, exported_at)
            .map(WrittenExport::into_json);
    }
    // Every build knows every format; one without its exporter leaves it to `export.wasm`.
    #[cfg(not(feature = "file-exports"))]
    {
        // The scope is checked now, so a wrong one fails at once without starting a job.
        scoped_document(document, scope)?;
        let request = json!({
            "format": format_name,
            "scope": scope,
            "options": options,
            "exported_at": exported_at,
        });
        // Compact, not the file's indented text: it is written and read once more for every export.
        let document_bytes = write_compact_json(document).into_bytes();
        start_outside_export(state, request, document_bytes, environment);
        Ok(Value::Null)
    }
    #[cfg(feature = "file-exports")]
    Err(CoreFailure::new(
        ErrorCode::Internal,
        format!("The {format_name} exporter is missing"),
    ))
}

/// The bytes of the exporter's text, or of a zip of its files.
#[cfg_attr(
    not(feature = "file-exports"),
    expect(unused_variables, reason = "only a zip is dated")
)]
fn written_export(output: ExportOutput, exported_at: u64) -> Result<WrittenExport, CoreFailure> {
    let (mime, bytes) = match output.content {
        ExportContent::Text(text) => (output.mime, text.into_bytes()),
        #[cfg(feature = "file-exports")]
        ExportContent::Files(files) => (ZIP_MIME_TYPE.to_owned(), zip_of(&files, exported_at)?),
    };
    Ok(WrittenExport {
        filename: output.filename,
        mime,
        bytes,
    })
}

#[cfg(all(test, feature = "file-exports"))]
mod tests {
    use super::*;
    use crate::export::ExportedFile;

    fn answer_to(content: ExportContent) -> Value {
        let output = ExportOutput {
            filename: "Shop".to_owned(),
            mime: "text/plain".to_owned(),
            content,
        };
        written_export(output, 1_797_067_805_007)
            .expect("an answer")
            .into_json()
    }

    // AC: EX-03.1
    #[test]
    fn several_files_are_answered_with_their_zip_and_a_text_with_its_bytes() {
        let files = vec![ExportedFile {
            path: "migrations/users.php".to_owned(),
            text: "<?php\n".to_owned(),
        }];
        let zip = zip_of(&files, 1_797_067_805_007).expect("a zip");
        let zipped = answer_to(ExportContent::Files(files));
        assert_eq!(zipped["mime"], "application/zip");
        assert_eq!(zipped["filename"], "Shop");
        assert_eq!(Bytes::from_json(&zipped["bytes"]).expect("bytes").0, zip);
        let text = answer_to(ExportContent::Text("\u{e9}".to_owned()));
        assert_eq!(text["mime"], "text/plain");
        assert_eq!(
            Bytes::from_json(&text["bytes"]).expect("bytes").0,
            [0xc3, 0xa9]
        );
    }
}
