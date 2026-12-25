//! The reader of code mode, in the module that has the DBML parser.

use std::fmt;

use serde_json::json;

use super::text_edit::{byte_offset, unit_count};
use super::{
    CodeFinding, CodeReading, CodeReadingAnswer, CodeReadingRequest, CodeWriting, DiagramChange,
    FoundCode, SchemaChange, TextEdit, WrittenCode,
};
use crate::dbml::{
    Diagnostic, FollowedText, KnownText, ParsedText, ProjectDetails, ReadText, Severity, diagnose,
    differing_ids, follow_schema, format_dbml, keep_known_objects, map_to_schema,
    move_relationships, parse, place_at, place_of_table,
};
use crate::model::{Dialect, Id, SchemaSection};
use crate::protocol::{CoreFailure, DbmlDiagnostic, DbmlSeverity, ErrorCode};

/// The last good reading, with the ids the document has.
struct LastReading {
    reading_id: u64,
    schema: SchemaSection,
    name: String,
    description: String,
    /// Whether the text's `Project` had a `Note`, so leaving it out empties the description.
    has_project_note: bool,
    /// The text that says this schema, when an edit of it can be read alone.
    known_text: Option<KnownText>,
}

impl LastReading {
    /// Reads `text` when only one table or a comment differs in it, or gives `None`.
    fn reread(
        &mut self,
        text: &str,
        dialect: Dialect,
        new_id: &mut dyn FnMut() -> Id,
    ) -> Option<CodeReading> {
        let known_text = self.known_text.as_mut()?;
        let reread = known_text.reread(text, dialect, &self.schema, new_id)?;
        let mut change = SchemaChange::default();
        if let Some((place, table)) = reread.changed_table {
            change = SchemaChange::of_table(table.clone());
            self.schema.tables[place] = table;
        }
        let diagnostics = reread.diagnostics.into_iter();
        Some(CodeReading {
            diagnostics: diagnostics.map(diagnostic_for_editors).collect(),
            change,
            name: None,
            description: None,
        })
    }

    /// Notes a change of the diagram, and gives the parts of it a `Project` can say.
    fn take_in(&mut self, change: DiagramChange) -> ProjectDetails {
        self.known_text = None;
        change.schema.apply(&mut self.schema);
        if let Some(name) = &change.name {
            self.name.clone_from(name);
        }
        if let Some(description) = &change.description {
            self.description.clone_from(description);
        }
        ProjectDetails {
            name: change.name,
            note: change.description,
            database_type: None,
        }
    }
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

    /// `read` for a request in JSON text, with the answer as JSON text: a [`CodeReadingAnswer`], or
    /// `{ "failed": <CoreFailure> }`. The JSON is read and written here and not in the crate of the
    /// module, which would compile all of the model's readers a second time.
    pub fn read_json(
        &mut self,
        request_json: &str,
        text: &str,
        schema_json: Option<&str>,
        new_id: &mut dyn FnMut() -> Id,
    ) -> String {
        serde_json::from_str(request_json)
            .and_then(
                |request| match self.read(request, text, schema_json, new_id) {
                    Ok(answer) => serde_json::to_string(&answer),
                    Err(failure) => Ok(json!({ "failed": failure }).to_string()),
                },
            )
            .unwrap_or_else(|error| {
                let failure = CoreFailure::new(
                    ErrorCode::Internal,
                    format!("The code could not be read: {error}"),
                );
                json!({ "failed": failure }).to_string()
            })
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
            known_changes,
            writing,
            is_formatting,
            finding,
            dialect,
            name,
            description,
        } = request;
        if is_formatting {
            return Ok(format_code(text, dialect));
        }
        if let Some(finding) = finding {
            return Ok(find_code(text, &finding));
        }
        let mut previous = match schema_json {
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
                known_text: None,
            },
            None => {
                let known = self.last.take();
                match known.filter(|last| Some(last.reading_id) == previous_reading_id) {
                    Some(last) => last,
                    None => return Ok(CodeReadingAnswer::NeedsSchema),
                }
            }
        };
        for change in known_changes {
            previous.take_in(change);
        }
        if let Some(writing) = writing {
            return Ok(self.write(text, writing, dialect, previous, reading_id, new_id));
        }
        if let Some(reading) = previous.reread(text, dialect, new_id) {
            previous.reading_id = reading_id;
            self.last = Some(previous);
            return Ok(CodeReadingAnswer::Read(Box::new(reading)));
        }
        let parsed = parse(text);
        let mapped = map_to_schema(&parsed, dialect);
        let found = diagnose(text, &parsed, &mapped, dialect);
        let known_text =
            KnownText::new(text, dialect, &parsed, !mapped.problems.is_empty(), &found);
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
            known_text,
        });
        self.leftovers = Some((parsed, previous_schema));
        Ok(CodeReadingAnswer::Read(Box::new(reading)))
    }

    /// Makes `text`, which says the schema of `previous`, follow each change after it.
    fn write(
        &mut self,
        text: &str,
        writing: CodeWriting,
        dialect: Dialect,
        mut previous: LastReading,
        reading_id: u64,
        new_id: &mut dyn FnMut() -> Id,
    ) -> CodeReadingAnswer {
        let mut read = ReadText::new(text.to_owned(), dialect, &previous.schema, new_id);
        if writing.is_first_look {
            if read.has_errors() {
                return CodeReadingAnswer::CannotWrite;
            }
            if !differing_ids(&read.schema, &previous.schema).is_empty() {
                return CodeReadingAnswer::DoesNotMatch;
            }
        }
        let mut written = WrittenCode {
            edits: Vec::with_capacity(writing.changes.len()),
            diagnostics: Vec::new(),
            rewritten_objects: 0,
            is_written_again: false,
        };
        let mut code_relationships = writing.code_relationships;
        for change in writing.changes {
            let is_moving = change.code_relationships.is_some();
            code_relationships = change.code_relationships.unwrap_or(code_relationships);
            let project = previous.take_in(change);
            let mut text = read.text.clone();
            let Some(followed) = follow_schema(
                read,
                &previous.schema,
                &project,
                dialect,
                code_relationships,
                new_id,
            ) else {
                return CodeReadingAnswer::CannotWrite;
            };
            let followed = if is_moving {
                move_relationships(followed, dialect, code_relationships, new_id)
            } else {
                followed
            };
            let FollowedText {
                read: new_read,
                edits,
                rewritten_objects,
                is_written_again,
            } = followed;
            let edit = edits.iter().fold(TextEdit::default(), |all, replacements| {
                let edit = TextEdit::from_replacements(&text, replacements);
                text = edit.apply(&text);
                all.then(&edit)
            });
            written.edits.push(edit);
            written.rewritten_objects += rewritten_objects;
            written.is_written_again |= is_written_again;
            read = new_read;
        }
        self.last = Some(LastReading {
            reading_id,
            known_text: read.known_text(dialect),
            schema: read.schema,
            has_project_note: (read.project.and_then(|project| project.note))
                .is_some_and(|note| !note.is_empty()),
            ..previous
        });
        let diagnostics = read.diagnostics.into_iter();
        written.diagnostics = diagnostics.map(diagnostic_for_editors).collect();
        CodeReadingAnswer::Written(Box::new(written))
    }
}

/// The changes that lay a text without errors out.
pub(super) fn format_code(text: &str, dialect: Dialect) -> CodeReadingAnswer {
    let parsed = parse(text);
    let mapped = map_to_schema(&parsed, dialect);
    let found = diagnose(text, &parsed, &mapped, dialect);
    if found.iter().any(|one| one.severity == Severity::Error) {
        return CodeReadingAnswer::HasErrors;
    }
    let edit = TextEdit::from_replacements(text, &format_dbml(text, &parsed));
    CodeReadingAnswer::Formatted(edit.to_changes(text))
}

/// The block a request looks for.
pub(super) fn find_code(text: &str, finding: &CodeFinding) -> CodeReadingAnswer {
    let parsed = parse(text);
    let place = match finding {
        CodeFinding::At(unit) => {
            byte_offset(text, *unit).and_then(|offset| place_at(&parsed, offset))
        }
        CodeFinding::Table(name_parts) => place_of_table(&parsed, name_parts),
    };
    CodeReadingAnswer::Found(place.map(|place| FoundCode {
        from: unit_count(&text[..place.range.start]),
        to: unit_count(&text[..place.range.end]),
        name_from: unit_count(&text[..place.name_start]),
        object: place.object,
    }))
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
