//! Reads and writes diagram files (`docs/plans/06-data-model.md`, File format), as
//! `packages/file-format` does: the same checks and problem codes when reading, and the same
//! bytes when writing (2-space indentation, the schema's key order, a final newline).

use std::fmt;
use std::io;

use serde::Serialize;
use serde_json::ser::{Formatter, PrettyFormatter};
use serde_json::{Serializer, Value};

use crate::model::Diagram;

/// The value of `format` in every diagram file.
pub const FORMAT_NAME: &str = "dbtablesketch";

/// The `format_version` this crate reads and writes.
pub const CURRENT_FORMAT_VERSION: u32 = 5;

/// Why a file could not be read, with the codes of the TypeScript reader
/// (`packages/file-format/src/read.ts`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum FileProblemCode {
    /// The file is not UTF-8 text or not valid JSON.
    NotJson,
    /// The file is JSON but not a diagram file.
    NotADiagram,
    /// `format_version` is missing or not a whole number of 0 or more.
    InvalidVersion,
    /// No upgrade step leads from the file's version to the current one.
    MissingUpgrade,
    /// The document does not follow the file format.
    InvalidDocument,
    /// A newer version's file whose known parts changed shape, so it cannot be shown.
    UnreadableNewerVersion,
}

/// A file that could not be read: a code, one sentence for the person opening it, and where the
/// problems are.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct FileProblem {
    /// What kind of problem it is.
    pub code: FileProblemCode,
    /// One sentence for the person opening the file.
    pub message: String,
    /// Where the problems are.
    pub details: Vec<String>,
}

impl FileProblem {
    fn new(code: FileProblemCode, message: impl Into<String>, details: Vec<String>) -> Self {
        Self {
            code,
            message: message.into(),
            details,
        }
    }
}

impl fmt::Display for FileProblem {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.message)?;
        for detail in &self.details {
            write!(formatter, "\n{detail}")?;
        }
        Ok(())
    }
}

impl std::error::Error for FileProblem {}

const BYTE_ORDER_MARK: char = '\u{feff}';

/// The `format_version` of a parsed file, when it is a whole number of 0 or more (as the
/// TypeScript reader accepts it, so `5.0` counts as 5).
fn format_version_of(document: &Value) -> Option<u64> {
    let version = document.get("format_version")?;
    if let Some(whole_number) = version.as_u64() {
        return Some(whole_number);
    }
    let number = version.as_f64()?;
    let is_whole = number >= 0.0 && number.fract() == 0.0 && number <= u64::MAX as f64;
    is_whole.then_some(number as u64)
}

/// Reads the text of a `.dbts.json` file of the current format version into a diagram.
///
/// Files of any other version are refused with [`FileProblemCode::InvalidVersion`] for now;
/// upgrading older files and opening newer ones read-only come next.
pub fn read_current_document(text: &str) -> Result<Diagram, FileProblem> {
    let text = text.strip_prefix(BYTE_ORDER_MARK).unwrap_or(text);
    let mut document: Value = serde_json::from_str(text).map_err(|error| {
        FileProblem::new(
            FileProblemCode::NotJson,
            "The file is not valid JSON.",
            vec![error.to_string()],
        )
    })?;
    let is_diagram = document
        .as_object()
        .is_some_and(|fields| fields.get("format").and_then(Value::as_str) == Some(FORMAT_NAME));
    if !is_diagram {
        return Err(FileProblem::new(
            FileProblemCode::NotADiagram,
            "The file is JSON, but not a DBTableSketch diagram.",
            Vec::new(),
        ));
    }
    let Some(version) = format_version_of(&document) else {
        return Err(FileProblem::new(
            FileProblemCode::InvalidVersion,
            "The diagram file has no valid format_version (a whole number of 0 or more).",
            Vec::new(),
        ));
    };
    if version != u64::from(CURRENT_FORMAT_VERSION) {
        return Err(FileProblem::new(
            FileProblemCode::InvalidVersion,
            format!(
                "The diagram uses file format version {version}; this app reads only version {CURRENT_FORMAT_VERSION} so far."
            ),
            Vec::new(),
        ));
    }
    // A whole number written as `5.0` reads as 5, as in the TypeScript reader.
    document["format_version"] = Value::from(CURRENT_FORMAT_VERSION);
    serde_json::from_value(document).map_err(|error| {
        FileProblem::new(
            FileProblemCode::InvalidDocument,
            "The diagram file is damaged or was changed by hand: it does not follow the DBTableSketch file format.",
            vec![error.to_string()],
        )
    })
}

/// The text of a `.dbts.json` file for a diagram: the bytes `writeDiagramFile` in
/// `packages/file-format/src/write.ts` gives for the same diagram.
pub fn write_document(diagram: &Diagram) -> String {
    let mut bytes = Vec::new();
    let mut serializer = Serializer::with_formatter(&mut bytes, FileFormatter::default());
    diagram
        .serialize(&mut serializer)
        .expect("a diagram always serializes: every map key is a string and every value is JSON");
    bytes.push(b'\n');
    String::from_utf8(bytes).expect("serde_json writes UTF-8")
}

/// The text of a number as JavaScript's `JSON.stringify` writes it: whole numbers without a
/// fraction (`40`, not `40.0`), and exponents from `1e21` up and below `1e-6`, with a sign
/// (`1e+21`, `1e-7`).
fn javascript_number_text(number: f64) -> String {
    if number == 0.0 {
        // Also -0, which JavaScript writes as 0.
        return "0".to_owned();
    }
    let magnitude = number.abs();
    if (1e-6..1e21).contains(&magnitude) {
        return number.to_string();
    }
    let exponent_text = format!("{number:e}");
    match exponent_text.split_once('e') {
        Some((digits, exponent)) if !exponent.starts_with('-') => format!("{digits}e+{exponent}"),
        _ => exponent_text,
    }
}

/// `serde_json`'s pretty printer with two spaces, writing numbers as JavaScript does.
#[derive(Default)]
struct FileFormatter {
    pretty_formatter: PrettyFormatter<'static>,
}

impl Formatter for FileFormatter {
    fn write_f64<W: ?Sized + io::Write>(&mut self, writer: &mut W, value: f64) -> io::Result<()> {
        writer.write_all(javascript_number_text(value).as_bytes())
    }

    fn begin_array<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.begin_array(writer)
    }

    fn end_array<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.end_array(writer)
    }

    fn begin_array_value<W: ?Sized + io::Write>(
        &mut self,
        writer: &mut W,
        is_first: bool,
    ) -> io::Result<()> {
        self.pretty_formatter.begin_array_value(writer, is_first)
    }

    fn end_array_value<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.end_array_value(writer)
    }

    fn begin_object<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.begin_object(writer)
    }

    fn end_object<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.end_object(writer)
    }

    fn begin_object_key<W: ?Sized + io::Write>(
        &mut self,
        writer: &mut W,
        is_first: bool,
    ) -> io::Result<()> {
        self.pretty_formatter.begin_object_key(writer, is_first)
    }

    fn begin_object_value<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.begin_object_value(writer)
    }

    fn end_object_value<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        self.pretty_formatter.end_object_value(writer)
    }
}

#[cfg(test)]
mod tests {
    use super::javascript_number_text;

    #[test]
    fn numbers_are_written_as_javascript_writes_them() {
        let cases = [
            (40.0, "40"),
            (-320.5, "-320.5"),
            (80.25, "80.25"),
            (0.1, "0.1"),
            (-0.0, "0"),
            (0.000001, "0.000001"),
            (1e-7, "1e-7"),
            (1.5e-7, "1.5e-7"),
            (1e20, "100000000000000000000"),
            (1e21, "1e+21"),
            (-2.5e22, "-2.5e+22"),
        ];
        for (number, expected_text) in cases {
            assert_eq!(javascript_number_text(number), expected_text, "{number}");
        }
    }
}
