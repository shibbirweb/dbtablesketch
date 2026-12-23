//! Importing our own `.dbts.json` files into the open diagram (IM-02, EX-06.1;
//! `json-importer.ts`): the file is read by `file_format` (older versions are upgraded, a newer
//! one is refused here, since its unknown fields would be dropped), and every object comes along
//! with its layout.

#[cfg(feature = "import")]
use serde_json::{Map, json};

use super::Importer;
#[cfg(feature = "import")]
use super::{ImportInput, ImportParse, ImportStep, ImportWarning, ParsedImport};
#[cfg(feature = "import")]
use crate::file_format::read_document;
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
    fn start(&self, input: ImportInput) -> Box<dyn ImportParse> {
        Box::new(JsonParse { bytes: input.bytes })
    }
}

/// A JSON import: the file is read in one slice.
#[cfg(feature = "import")]
#[derive(Debug)]
struct JsonParse {
    bytes: Vec<u8>,
}

#[cfg(feature = "import")]
impl ImportParse for JsonParse {
    fn advance(&mut self, _slice: &mut WorkSlice<'_>) -> Result<ImportStep, CoreFailure> {
        let read = read_document(&self.bytes).map_err(|problem| {
            CoreFailure::with_details(
                ErrorCode::ParseError,
                problem.message,
                Map::from_iter([
                    ("problem".to_string(), json!(problem.code)),
                    ("problems".to_string(), json!(problem.details)),
                ]),
            )
        })?;
        if read.is_read_only {
            return Err(CoreFailure::new(
                ErrorCode::Unsupported,
                "This file comes from a newer version of DBTableSketch, so it cannot be imported; open it instead",
            ));
        }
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
