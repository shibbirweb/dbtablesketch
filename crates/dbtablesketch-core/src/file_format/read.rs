//! Reads a diagram file step by step as `readDiagramFile` in `packages/file-format/src/read.ts`:
//! text, JSON, `format`, version, then a newer file read-only, an older one upgraded, and the
//! current one checked against the schema before it becomes the model.

use serde_json::Value;

use super::schema_validation::{known_parts, lenient_schema_problems, schema_problems};
use super::upgrade::{UpgradeStep, format_version_of, upgrade_document};
use super::{
    CURRENT_FORMAT_VERSION, FORMAT_NAME, FileProblem, FileProblemCode, SHIPPED_UPGRADE_STEPS,
};
use crate::model::Diagram;

/// A diagram read from a file, with what the person opening it should know.
#[derive(Debug, Clone, PartialEq)]
pub struct ReadDocument {
    /// The diagram, in the current format version unless [`ReadDocument::is_read_only`].
    pub diagram: Diagram,
    /// True for a file from a newer `format_version`: show it, never edit or save it. Its
    /// diagram holds only the parts this version knows.
    pub is_read_only: bool,
    /// The version the file had when it was upgraded, otherwise `None`.
    pub upgraded_from: Option<u32>,
    /// Sentences for the person opening the file, such as that it was upgraded.
    pub warnings: Vec<String>,
}

const BYTE_ORDER_MARK: char = '\u{feff}';

const INVALID_DOCUMENT_MESSAGE: &str = "The diagram file is damaged or was changed by hand: it does not follow the DBTableSketch file format.";

/// Reads the bytes or text (`text.as_bytes()`) of a `.dbts.json` file into a diagram of the
/// current format version, upgrading older files with the shipped steps.
pub fn read_document(content: &[u8]) -> Result<ReadDocument, FileProblem> {
    read_document_with_upgrade_steps(content, SHIPPED_UPGRADE_STEPS)
}

/// [`read_document`] with the upgrade steps a test brings instead of the shipped ones.
pub fn read_document_with_upgrade_steps(
    content: &[u8],
    upgrade_steps: &[&dyn UpgradeStep],
) -> Result<ReadDocument, FileProblem> {
    let Ok(text) = std::str::from_utf8(content) else {
        return Err(FileProblem::new(
            FileProblemCode::NotJson,
            "The file is not text in UTF-8, so it is not a diagram file.",
            Vec::new(),
        ));
    };
    let text = text.strip_prefix(BYTE_ORDER_MARK).unwrap_or(text);
    let parsed: Value = serde_json::from_str(text).map_err(|error| {
        FileProblem::new(
            FileProblemCode::NotJson,
            "The file is not valid JSON.",
            vec![error.to_string()],
        )
    })?;
    let is_diagram = parsed
        .as_object()
        .is_some_and(|fields| fields.get("format").and_then(Value::as_str) == Some(FORMAT_NAME));
    if !is_diagram {
        return Err(FileProblem::new(
            FileProblemCode::NotADiagram,
            "The file is JSON, but not a DBTableSketch diagram.",
            Vec::new(),
        ));
    }
    let Some(version) = format_version_of(&parsed) else {
        return Err(FileProblem::new(
            FileProblemCode::InvalidVersion,
            "The diagram file has no valid format_version (a whole number of 0 or more).",
            Vec::new(),
        ));
    };

    if version > u64::from(CURRENT_FORMAT_VERSION) {
        return read_newer_document(&parsed, version);
    }

    let mut document = parsed;
    let mut warnings = Vec::new();
    let mut upgraded_from = None;
    if version < u64::from(CURRENT_FORMAT_VERSION) {
        document = upgrade_document(&document, CURRENT_FORMAT_VERSION, upgrade_steps).map_err(
            |missing_step| {
                FileProblem::new(
                    FileProblemCode::MissingUpgrade,
                    format!(
                        "The diagram uses file format version {version}, which this app cannot upgrade (no step from version {}).",
                        missing_step.from_version
                    ),
                    Vec::new(),
                )
            },
        )?;
        warnings.push(format!(
            "The diagram was saved in file format version {version}; it was upgraded to version {CURRENT_FORMAT_VERSION} and will be saved in that version."
        ));
        upgraded_from = u32::try_from(version).ok();
    }

    let problems = schema_problems(&document);
    if !problems.is_empty() {
        return Err(FileProblem::new(
            FileProblemCode::InvalidDocument,
            INVALID_DOCUMENT_MESSAGE,
            problems,
        ));
    }
    let diagram = diagram_from_value(document).map_err(|detail| {
        FileProblem::new(
            FileProblemCode::InvalidDocument,
            INVALID_DOCUMENT_MESSAGE,
            vec![detail],
        )
    })?;
    Ok(ReadDocument {
        diagram,
        is_read_only: false,
        upgraded_from,
        warnings,
    })
}

/// A file from a newer format version: shown read-only when the parts this version knows still
/// have their shapes, refused otherwise.
fn read_newer_document(parsed: &Value, version: u64) -> Result<ReadDocument, FileProblem> {
    let unreadable = |details: Vec<String>| {
        FileProblem::new(
            FileProblemCode::UnreadableNewerVersion,
            format!(
                "The diagram was saved by a newer version of DBTableSketch (file format version {version}; this app reads up to version {CURRENT_FORMAT_VERSION}) and cannot be shown. Update DBTableSketch to open it."
            ),
            details,
        )
    };
    let problems = lenient_schema_problems(parsed);
    if !problems.is_empty() {
        return Err(unreadable(problems));
    }
    let diagram =
        diagram_from_value(known_parts(parsed)).map_err(|detail| unreadable(vec![detail]))?;
    Ok(ReadDocument {
        diagram,
        is_read_only: true,
        upgraded_from: None,
        warnings: vec![format!(
            "The diagram was saved by a newer version of DBTableSketch (file format version {version}; this app reads up to version {CURRENT_FORMAT_VERSION}). It is open read-only: update DBTableSketch to edit it."
        )],
    })
}

/// Reads a document this app wrote itself (`write_compact_json`) as it is: without the checks and
/// upgrades of opening a file, so an open diagram of a newer version comes back too.
pub fn read_written_document(bytes: &[u8]) -> Result<Diagram, String> {
    // Straight into the model, not through a JSON value as files are read: the first export of a
    // large diagram would wait for that value's memory.
    serde_json::from_slice(bytes).map_err(|error| error.to_string())
}

/// The model of a document that passed the schema check. Whole numbers written with a fraction
/// (`1.0`) are whole numbers to the schema, as in JavaScript, so they become integers first.
fn diagram_from_value(mut document: Value) -> Result<Diagram, String> {
    write_whole_numbers_as_integers(&mut document);
    serde_json::from_value(document).map_err(|error| error.to_string())
}

fn write_whole_numbers_as_integers(value: &mut Value) {
    match value {
        Value::Number(number) if !number.is_i64() && !number.is_u64() => {
            if let Some(float) = number.as_f64()
                && float.fract() == 0.0
                && float.abs() < 9_007_199_254_740_992.0
            {
                // Below 2^53 every whole f64 is exactly an i64.
                *value = Value::from(float as i64);
            }
        }
        Value::Array(items) => items.iter_mut().for_each(write_whole_numbers_as_integers),
        Value::Object(fields) => fields
            .values_mut()
            .for_each(write_whole_numbers_as_integers),
        _ => {}
    }
}
