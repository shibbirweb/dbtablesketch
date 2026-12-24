//! Reading an input with the importer registry (`parse-import.ts`), shared by `import.parse` and
//! by `open` of a format other than our own. The request is checked before any work
//! (the size limit first, IM-06.2); the parse then runs as a job with progress and cancel.

use std::fmt;

use serde_json::{Map, Value, json};

#[cfg(not(feature = "import-parsers"))]
use super::outside_parse::OutsideParse;
#[cfg(feature = "import-parsers")]
use super::{ImportInput, ImportParse};
use super::{
    ImportStep, ImportWarning, LARGEST_IMPORT_BYTES, ParsedImport, detect_importer, importer_for,
};
use crate::core::CoreEnvironment;
#[cfg(not(feature = "import-parsers"))]
use crate::jobs::OutsideStep;
use crate::jobs::{JobStep, JobWork, WorkSlice};
use crate::model::Dialect;
use crate::protocol::{CoreFailure, ErrorCode, javascript_text, require_bytes};
use crate::session::CoreState;

/// Where an import goes in an empty diagram: near the top left, not on the origin (IM-05.6).
pub const FIRST_IMPORT_POSITION: (f64, f64) = (80.0, 80.0);

/// The label of an import's `progress` events and of its `cancelled` message.
const IMPORT_JOB_LABEL: &str = "Import";

/// What a request does with the parsed input once the job has read it, such as `import.parse`
/// keeping it by import id; its result answers the request.
pub type ImportCompletion = Box<
    dyn FnOnce(
        ParsedImport,
        &mut CoreState,
        &mut dyn CoreEnvironment,
    ) -> Result<Value, CoreFailure>,
>;

/// The input as text, without its byte order mark: UTF-8, or UTF-16 when it starts with the mark
/// of one, as the scripts SQL Server Management Studio saves can. Invalid bytes are replaced, as
/// `TextDecoder` does.
pub fn text_of(bytes: &[u8]) -> String {
    let utf16_unit: fn([u8; 2]) -> u16 = match bytes {
        [0xff, 0xfe, ..] => u16::from_le_bytes,
        [0xfe, 0xff, ..] => u16::from_be_bytes,
        _ => {
            let text = String::from_utf8_lossy(bytes);
            return text.strip_prefix('\u{feff}').unwrap_or(&text).to_string();
        }
    };
    let (pairs, rest) = bytes[2..].as_chunks::<2>();
    let units = pairs.iter().map(|pair| utf16_unit(*pair));
    let mut text: String = char::decode_utf16(units)
        .map(|character| character.unwrap_or(char::REPLACEMENT_CHARACTER))
        .collect();
    if !rest.is_empty() {
        text.push(char::REPLACEMENT_CHARACTER);
    }
    text
}

/// Checks the request before any work, so a bad one fails at once without starting a job: the
/// bytes, their size and the dialect. Returns the bytes.
pub fn check_import_request(
    payload: &Map<String, Value>,
    request_type: &str,
) -> Result<Vec<u8>, CoreFailure> {
    let bytes = require_bytes(
        payload,
        "bytes",
        &format!("{request_type} needs the input's bytes as an ArrayBuffer"),
    )?;
    check_import_size(&bytes)?;
    requested_dialect(payload)?;
    Ok(bytes)
}

/// Fails with `too_large` when the input is over the import limit (IM-06.2); `open` of an
/// imported format checks only this, since it takes no dialect.
pub fn check_import_size(bytes: &[u8]) -> Result<(), CoreFailure> {
    check_input_length(bytes.len())
}

/// Fails with `too_large` when an input of so many bytes is over the import limit (IM-06.2).
pub fn check_input_length(byte_count: usize) -> Result<(), CoreFailure> {
    if byte_count > LARGEST_IMPORT_BYTES {
        return Err(CoreFailure::with_details(
            ErrorCode::TooLarge,
            format!(
                "The input is over the {} MB import limit",
                LARGEST_IMPORT_BYTES / (1024 * 1024)
            ),
            Map::from_iter([
                ("bytes".to_string(), json!(byte_count)),
                ("limit".to_string(), json!(LARGEST_IMPORT_BYTES)),
            ]),
        ));
    }
    Ok(())
}

/// The dialect the request asks for, `None` when it names none; anything but a dialect name is
/// `invalid_request`.
fn requested_dialect(payload: &Map<String, Value>) -> Result<Option<Dialect>, CoreFailure> {
    let Some(value) = payload.get("dialect") else {
        return Ok(None);
    };
    value
        .as_str()
        .and_then(|_| serde_json::from_value::<Dialect>(value.clone()).ok())
        .map(Some)
        .ok_or_else(|| {
            CoreFailure::new(
                ErrorCode::InvalidRequest,
                format!("Unknown dialect {}", javascript_text(Some(value))),
            )
        })
}

/// The failure of a format this build has no importer or no parser for.
pub fn unsupported_format(format: Option<&Value>) -> CoreFailure {
    CoreFailure::with_details(
        ErrorCode::Unsupported,
        format!("This core cannot import {} yet", javascript_text(format)),
        Map::from_iter([("format".to_string(), format.cloned().unwrap_or(Value::Null))]),
    )
}

/// Picks the importer (the requested format, or the one that detects the text) and starts the
/// parse as a job: its first `progress` event goes out now, before any parsing, and `completion`
/// answers the request once the input is read. A format this core lacks is `unsupported`; text
/// no importer recognizes is `parse_error`. With the parsers built in the job parses the input
/// itself; without them the job waits for the parse done outside the core (`outside_parse.rs`).
pub fn start_import_parse(
    state: &mut CoreState,
    payload: &Map<String, Value>,
    bytes: Vec<u8>,
    diagram_dialect: Option<Dialect>,
    completion: ImportCompletion,
    environment: &mut dyn CoreEnvironment,
) -> Result<(), CoreFailure> {
    let text = text_of(&bytes);
    let importer = match payload.get("format") {
        None => detect_importer(&text).ok_or_else(|| {
            CoreFailure::new(
                ErrorCode::ParseError,
                "The format of this input could not be recognized",
            )
        })?,
        Some(format) => format
            .as_str()
            .and_then(importer_for)
            .ok_or_else(|| unsupported_format(Some(format)))?,
    };
    let dialect = requested_dialect(payload)?;
    #[cfg(feature = "import-parsers")]
    let parse = importer
        .start(ImportInput {
            text,
            bytes,
            dialect,
            diagram_dialect,
            failed_statements: Vec::new(),
        })
        .ok_or_else(|| unsupported_format(Some(&json!(importer.format()))))?;
    // The bytes stay with the host, which hands its own copy to the import worker.
    #[cfg(not(feature = "import-parsers"))]
    let parse = {
        drop((text, bytes));
        OutsideParse::new(importer.format(), dialect, diagram_dialect)
    };
    let work = ImportJob {
        parse,
        parsed: None,
        completion: Some(completion),
    };
    state.start_job(IMPORT_JOB_LABEL, Box::new(work), environment);
    Ok(())
}

/// The line a log entry sorts by: entries without a line go last.
fn sort_line(line: Option<u64>) -> u64 {
    line.unwrap_or(u64::MAX)
}

/// Sorts the import log's warnings by line; a stable sort, so entries on one line keep their order.
pub(super) fn sort_warnings(warnings: &mut [ImportWarning]) {
    warnings.sort_by_key(|warning| sort_line(warning.line));
}

/// An import as a job: the parse in slices, then the request's completion.
struct ImportJob {
    #[cfg(feature = "import-parsers")]
    parse: Box<dyn ImportParse>,
    #[cfg(not(feature = "import-parsers"))]
    parse: OutsideParse,
    parsed: Option<ParsedImport>,
    completion: Option<ImportCompletion>,
}

impl fmt::Debug for ImportJob {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("ImportJob")
            .field("parse", &self.parse)
            .field("parsed", &self.parsed)
            .finish_non_exhaustive()
    }
}

impl JobWork for ImportJob {
    #[cfg_attr(not(feature = "import-parsers"), allow(unused_variables))]
    fn advance(&mut self, slice: &mut WorkSlice<'_>) -> Result<JobStep, CoreFailure> {
        #[cfg(feature = "import-parsers")]
        let step = self.parse.advance(slice)?;
        #[cfg(not(feature = "import-parsers"))]
        let step = self.parse.advance()?;
        match step {
            ImportStep::Working { done, total } => Ok(JobStep::Working { done, total }),
            ImportStep::Finished(parsed) => {
                let mut parsed = *parsed;
                // Stable sorts, so entries on one line keep the order the importer found them in.
                sort_warnings(&mut parsed.warnings);
                parsed
                    .skipped
                    .sort_by_key(|skipped| sort_line(skipped.line));
                self.parsed = Some(parsed);
                Ok(JobStep::Done)
            }
        }
    }

    #[cfg(not(feature = "import-parsers"))]
    fn take_outside_request(&mut self) -> Option<Value> {
        self.parse.take_request()
    }

    #[cfg(not(feature = "import-parsers"))]
    fn is_waiting_outside(&self) -> bool {
        self.parse.is_waiting()
    }

    #[cfg(not(feature = "import-parsers"))]
    fn receive_outside_step(&mut self, step: OutsideStep) -> bool {
        self.parse.receive(step);
        true
    }

    fn finish(
        &mut self,
        state: &mut CoreState,
        environment: &mut dyn CoreEnvironment,
    ) -> Result<Value, CoreFailure> {
        let (Some(parsed), Some(completion)) = (self.parsed.take(), self.completion.take()) else {
            return Err(CoreFailure::new(
                ErrorCode::Internal,
                "The import finished before its input was read",
            ));
        };
        completion(parsed, state, environment)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_drops_the_byte_order_mark_and_replaces_invalid_bytes() {
        assert_eq!(text_of(b"\xef\xbb\xbfCREATE"), "CREATE");
        assert_eq!(text_of(b"a\xffb"), "a\u{fffd}b");
    }

    #[test]
    fn checks_bytes_size_and_dialect_before_any_work() {
        let request = |payload: Value| {
            check_import_request(payload.as_object().expect("an object"), "import.parse")
        };
        let missing = request(json!({})).expect_err("no bytes");
        assert_eq!(
            missing.message,
            "import.parse needs the input's bytes as an ArrayBuffer"
        );
        let too_large = request(json!({
            "bytes": { "$bytes": vec![32; LARGEST_IMPORT_BYTES + 1] },
            "dialect": "nonsense",
        }))
        .expect_err("over the limit");
        assert_eq!(too_large.code, ErrorCode::TooLarge);
        assert_eq!(
            too_large.message,
            "The input is over the 10 MB import limit"
        );
        let dialect = request(json!({ "bytes": { "$bytes": [] }, "dialect": "oracle" }))
            .expect_err("an unknown dialect");
        assert_eq!(dialect.message, "Unknown dialect oracle");
        let accepted = request(json!({ "bytes": { "$bytes": [123] }, "dialect": "mysql" }));
        assert_eq!(accepted, Ok(vec![123]));
    }
}
