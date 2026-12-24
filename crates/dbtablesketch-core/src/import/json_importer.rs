//! Importing our own `.dbts.json` files into the open diagram (IM-02, EX-06.1;
//! `json-importer.ts`): the file is read by `file_format` (older versions are upgraded, a newer
//! one is refused, since its unknown fields would be dropped), and every object comes along
//! with its layout.

#[cfg(feature = "import")]
use serde_json::{Map, json};

use super::Importer;
#[cfg(feature = "import")]
use super::{ImportInput, ImportParse, ImportStep, ImportWarning, ParsedImport, text_of};
#[cfg(feature = "import")]
use crate::file_format::{
    CURRENT_FORMAT_VERSION, FileProblem, FileProblemCode, format_version_of, read_document,
};
#[cfg(feature = "import")]
use crate::jobs::WorkSlice;
#[cfg(feature = "import")]
use crate::protocol::{CoreFailure, ErrorCode};

/// How far into the text detection looks for `"format": "dbtablesketch"`.
const DETECTION_CHARACTERS: usize = 2048;

/// The importer of our own JSON format, `dbtablesketch`.
#[derive(Debug, Clone, Copy)]
pub struct JsonImporter;

/// Whitespace as JavaScript's `trimStart` and `\s` see it, which includes the byte order mark.
fn is_javascript_whitespace(character: char) -> bool {
    character.is_whitespace() || character == '\u{feff}'
}

/// Whether the text has `"format"`, optional whitespace, `:`, optional whitespace and
/// `"dbtablesketch"` (`/"format"\s*:\s*"dbtablesketch"/`).
fn names_our_format(text: &str) -> bool {
    text.match_indices("\"format\"").any(|(start, key)| {
        let after_key = text[start + key.len()..].trim_start_matches(is_javascript_whitespace);
        after_key.strip_prefix(':').is_some_and(|after_colon| {
            after_colon
                .trim_start_matches(is_javascript_whitespace)
                .starts_with("\"dbtablesketch\"")
        })
    })
}

impl Importer for JsonImporter {
    fn format(&self) -> &'static str {
        "dbtablesketch"
    }

    fn detects(&self, text: &str) -> bool {
        let start = text.trim_start_matches(is_javascript_whitespace);
        let beginning = match start.char_indices().nth(DETECTION_CHARACTERS) {
            Some((end, _)) => &start[..end],
            None => start,
        };
        start.starts_with('{') && names_our_format(beginning)
    }

    #[cfg(feature = "import")]
    fn start(&self, input: ImportInput) -> Option<Box<dyn ImportParse>> {
        Some(Box::new(JsonParse { bytes: input.bytes }))
    }
}

/// A JSON import: the file is read in one slice.
#[cfg(feature = "import")]
#[derive(Debug)]
struct JsonParse {
    bytes: Vec<u8>,
}

#[cfg(feature = "import")]
impl JsonParse {
    /// A newer file, whether it could be shown or not (IM-11.5).
    fn newer_file_failure(&self) -> CoreFailure {
        let version = serde_json::from_str(&text_of(&self.bytes))
            .ok()
            .and_then(|document| format_version_of(&document))
            .unwrap_or_default();
        CoreFailure::new(
            ErrorCode::Unsupported,
            format!(
                "This file was saved by a newer version of DBTableSketch (file format version {version}; this app reads up to version {CURRENT_FORMAT_VERSION}), so it cannot be imported. Update DBTableSketch to import it."
            ),
        )
    }
}

/// An invalid file's failure: its message with the first problem and its JSON path (IM-11.5),
/// and every problem in the details.
#[cfg(feature = "import")]
fn invalid_file_failure(problem: FileProblem) -> CoreFailure {
    let message = match problem.details.first() {
        Some(first_problem) if problem.code == FileProblemCode::InvalidDocument => {
            format!("{} First problem: {first_problem}", problem.message)
        }
        _ => problem.message,
    };
    CoreFailure::with_details(
        ErrorCode::ParseError,
        message,
        Map::from_iter([
            ("problem".to_string(), json!(problem.code)),
            ("problems".to_string(), json!(problem.details)),
        ]),
    )
}

#[cfg(feature = "import")]
impl ImportParse for JsonParse {
    fn advance(&mut self, _slice: &mut WorkSlice<'_>) -> Result<ImportStep, CoreFailure> {
        let read = match read_document(&self.bytes) {
            Ok(read) if read.is_read_only => return Err(self.newer_file_failure()),
            Ok(read) => read,
            Err(problem) if problem.code == FileProblemCode::UnreadableNewerVersion => {
                return Err(self.newer_file_failure());
            }
            Err(problem) => return Err(invalid_file_failure(problem)),
        };
        let diagram = read.diagram;
        Ok(ImportStep::Finished(Box::new(ParsedImport {
            format: "dbtablesketch".to_string(),
            dialect: diagram.dialect,
            schema: diagram.schema,
            layout: diagram.layout,
            warnings: read
                .warnings
                .into_iter()
                .map(|message| ImportWarning {
                    line: None,
                    message,
                })
                .collect(),
            skipped: Vec::new(),
            outside_foreign_keys: Vec::new(),
            dbml_text: None,
        })))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_our_format_near_the_start_of_a_json_object() {
        let importer = JsonImporter;
        assert!(importer.detects("\u{feff}  {\"format\" :\n \"dbtablesketch\", \"id\": 1}"));
        assert!(!importer.detects("[{\"format\": \"dbtablesketch\"}]"));
        assert!(!importer.detects("{\"format\": \"other\"}"));
        assert!(!importer.detects("CREATE TABLE users (id int);"));
        let far = format!(
            "{{\"padding\": \"{}\", \"format\": \"dbtablesketch\"}}",
            "x".repeat(2100)
        );
        assert!(!importer.detects(&far));
    }
}
