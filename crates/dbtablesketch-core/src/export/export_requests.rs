//! The `export` request (`09-core-interface.md`, Export; `export-requests.ts`): the scope is cut
//! first (EX-01.2), then the format's exporter writes it. Read-only diagrams export too
//! (CR-06.3). The output travels as bytes: a text as UTF-8, several files as one zip.

use serde_json::{Map, Value, json};

use super::zip_file::{ZIP_MIME_TYPE, zip_of};
use super::{ExportContent, ExportInput, ExportOutput, exporter_for, scoped_document};
use crate::core::{CoreEnvironment, RequestHandler};
use crate::protocol::{Bytes, CoreFailure, ErrorCode, javascript_text};
use crate::session::CoreState;

/// The export requests by name, for the core's request registry.
pub const EXPORT_REQUESTS: [(&str, RequestHandler); 1] = [("export", export_request)];

fn export_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = &state.require_document()?.diagram;
    let format = payload.get("format");
    let Some(exporter) = format.and_then(Value::as_str).and_then(exporter_for) else {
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
    let scoped = scoped_document(document, payload.get("scope"))?;
    let exported_at = environment.now_milliseconds();
    let output = exporter.write(&ExportInput {
        document: &scoped,
        whole_document: document,
        options,
        exported_at,
    })?;
    export_result(output, exported_at)
}

/// The answer to `export`: the bytes of the text, or of a zip of the files.
fn export_result(output: ExportOutput, exported_at: u64) -> Result<Value, CoreFailure> {
    let (mime, bytes) = match output.content {
        ExportContent::Text(text) => (output.mime, text.into_bytes()),
        ExportContent::Files(files) => (ZIP_MIME_TYPE.to_owned(), zip_of(&files, exported_at)?),
    };
    Ok(json!({
        "filename": output.filename,
        "mime": mime,
        "bytes": Bytes(bytes).into_json(),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::export::ExportedFile;

    fn answer_to(content: ExportContent) -> Value {
        let output = ExportOutput {
            filename: "Shop".to_owned(),
            mime: "text/plain".to_owned(),
            content,
        };
        export_result(output, 1_797_067_805_007).expect("an answer")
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
