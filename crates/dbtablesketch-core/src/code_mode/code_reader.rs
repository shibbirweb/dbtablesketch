//! The reader of code mode, in the module that has the DBML parser.

use std::fmt;

use super::{CodeReading, CodeReadingAnswer, CodeReadingRequest, SchemaChange};
use crate::dbml::{
    Diagnostic, ParsedText, ProjectDetails, Severity, diagnose, keep_known_objects, map_to_schema,
    parse,
};
use crate::model::{Id, SchemaSection};
use crate::protocol::{CoreFailure, DbmlDiagnostic, DbmlSeverity, ErrorCode};

/// The last good reading, with the ids the document has.
struct LastReading {
    reading_id: u64,
    schema: SchemaSection,
    name: String,
    description: String,
    /// Whether the text's `Project` had a `Note`, so leaving it out empties the description.
    has_project_note: bool,
}

/// Reads one diagram's text again and again.
#[derive(Default)]
pub struct CodeReader {
    last: Option<LastReading>,
    /// What the last text was read with, until `tidy` frees it.
    leftovers: Option<(ParsedText, SchemaSection)>,
}

/// Written by hand: a derived one would put the formatting of the whole model into `dbml.wasm`.
impl fmt::Debug for CodeReader {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("CodeReader")
    }
}

impl CodeReader {
    /// A reader that has read nothing.
    pub fn new() -> Self {
        Self::default()
    }

    /// Frees what the last text was read with. For a large text that takes a tenth of the reading,
    /// so the host calls it once the answer is on its way.
    pub fn tidy(&mut self) {
        self.leftovers = None;
    }

    /// Reads `text`. A text with errors changes nothing, and the reading before it stays the one
    /// the next text is compared with.
    pub fn read(
        &mut self,
        request: CodeReadingRequest,
        text: &str,
        schema_json: Option<&str>,
        new_id: &mut dyn FnMut() -> Id,
    ) -> Result<CodeReadingAnswer, CoreFailure> {
        let CodeReadingRequest {
            reading_id,
            previous_reading_id,
            dialect,
            name,
            description,
        } = request;
        let previous = match schema_json {
            Some(schema_json) => LastReading {
                reading_id,
                schema: serde_json::from_str(schema_json).map_err(|error| {
                    CoreFailure::new(
                        ErrorCode::Internal,
                        format!("The diagram could not be read beside its code: {error}"),
                    )
                })?,
                name,
                description,
                has_project_note: false,
            },
            None => {
                let known = self.last.take();
                match known.filter(|last| Some(last.reading_id) == previous_reading_id) {
                    Some(last) => last,
                    None => return Ok(CodeReadingAnswer::NeedsSchema),
                }
            }
        };
        let parsed = parse(text);
        let mapped = map_to_schema(&parsed, dialect);
        let found = diagnose(text, &parsed, &mapped, dialect);
        let has_errors = found.iter().any(|one| one.severity == Severity::Error);
        let mut reading = CodeReading {
            diagnostics: found.into_iter().map(diagnostic_for_editors).collect(),
            change: SchemaChange::default(),
            name: None,
            description: None,
        };
        if has_errors {
            self.last = Some(LastReading {
                reading_id,
                ..previous
            });
            return Ok(CodeReadingAnswer::Read(Box::new(reading)));
        }
        let schema = keep_known_objects(mapped.schema, &previous.schema, new_id);
        reading.change = SchemaChange::between(&previous.schema, &schema);
        let LastReading {
            schema: previous_schema,
            mut name,
            mut description,
            has_project_note,
            ..
        } = previous;
        // A text without a `Project`, or one without a name, says nothing about the diagram's.
        let (project_name, note) = match mapped.project {
            Some(ProjectDetails { name, note, .. }) => (
                name.filter(|name| !name.trim().is_empty()),
                Some(note.unwrap_or_default()),
            ),
            None => (None, None),
        };
        let has_note = note.as_ref().is_some_and(|note| !note.is_empty());
        if let Some(new_name) = project_name.filter(|new_name| *new_name != name) {
            reading.name = Some(new_name.clone());
            name = new_name;
        }
        if let Some(note) =
            note.filter(|note| *note != description && (has_note || has_project_note))
        {
            reading.description = Some(note.clone());
            description = note;
        }
        self.last = Some(LastReading {
            reading_id,
            schema,
            name,
            description,
            has_project_note: has_note,
        });
        self.leftovers = Some((parsed, previous_schema));
        Ok(CodeReadingAnswer::Read(Box::new(reading)))
    }
}

fn diagnostic_for_editors(found: Diagnostic) -> DbmlDiagnostic {
    DbmlDiagnostic {
        from: found.from,
        to: found.to,
        severity: match found.severity {
            Severity::Error => DbmlSeverity::Error,
            Severity::Notice => DbmlSeverity::Notice,
        },
        message: found.message,
    }
}
