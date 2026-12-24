//! `dbml.get` and `dbml.edit` (`09-core-interface.md`, Code mode), and what a reading of the text
//! does to the document.

use serde_json::{Map, Value, json};

use super::code_session::{CodeRequestKind, StartedReading, StepDirection};
use super::document_change::touched_ids;
use super::new_object_places::place_new_objects;
use super::{
    CodeReading, CodeReadingAnswer, CodeReadingRequest, CodeStep, DocumentChange, LayoutChange,
    OutsideCodeReading, SchemaChange, TextEdit,
};
use crate::core::{CoreEnvironment, RequestHandler};
use crate::dbml::write_dbml;
use crate::editing::HistoryEntry;
use crate::file_format::write_compact_json;
use crate::model::{Diagram, SchemaSection};
use crate::protocol::request_types::{DbmlEditPayload, DbmlEditResult, DbmlGetResult};
use crate::protocol::{
    CoreFailure, DbmlDiagnostic, DbmlDiagnosticsEvent, DbmlEditsEvent, DbmlRewrittenEvent,
    DbmlSeverity, ErrorCode, failure_message, success_message,
};
use crate::session::CoreState;
use crate::tools::require_snap_step;

/// The code mode requests by name, for the core's request registry.
pub const CODE_REQUESTS: [(&str, RequestHandler); 2] = [
    ("dbml.get", dbml_get_request),
    ("dbml.edit", dbml_edit_request),
];

/// The name of an undo step of code mode.
const STEP_LABEL: &str = "Edit code";

/// The warning of a text that was written again (CM-03.7).
const REWRITTEN_MESSAGE: &str = "The saved code did not match this diagram, so it was written again from the diagram. Comments in the old code are gone.";

fn dbml_get_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.require_document()?;
    write_text_if_needed(state);
    if state.code.diagnostics.is_some() || state.code.is_behind {
        return get_answer(state);
    }
    state.code.start_request(CodeRequestKind::Get);
    Ok(Value::Null)
}

fn dbml_edit_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.require_editable_document("dbml.edit")?;
    let snap_step = require_snap_step(payload)?;
    let edit: DbmlEditPayload =
        serde_json::from_value(Value::Object(payload.clone())).map_err(|error| {
            CoreFailure::new(
                ErrorCode::InvalidRequest,
                format!("dbml.edit cannot be read: {error}"),
            )
        })?;
    if edit.editor_revision != state.code.text_revision || state.code.is_behind {
        return Err(CoreFailure::with_details(
            ErrorCode::Conflict,
            "The code changed since this edit was made. Get it again with dbml.get",
            Map::from_iter([("text_revision".to_string(), json!(state.code.text_revision))]),
        ));
    }
    let text = current_text(state);
    let Some(text_edit) = TextEdit::from_changes(text, &edit.changes) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "dbml.edit: the changes must be in text order, apart from each other and inside the code",
        ));
    };
    if !text_edit.is_empty() {
        // Kept before it is read, so nothing that goes wrong from here on loses it.
        let edited_text = text_edit.apply(text);
        state.code.add_edit(text_edit);
        keep_text(state, edited_text);
        state.commit_text(environment);
    }
    state.code.snap_step = snap_step;
    state.code.start_request(CodeRequestKind::Edit);
    Ok(Value::Null)
}

/// Writes the document's text when it keeps none and none was written since its last change.
fn write_text_if_needed(state: &mut CoreState) {
    let Some(open) = &state.open else {
        return;
    };
    if state.code.text_revision == 0 {
        state.code.text_revision = 1;
        state.code.remember_document(&open.diagram);
    }
    if open.diagram.dbml_text.is_none() && state.code.written_text.is_none() {
        state.code.written_text = Some(write_dbml(&open.diagram.schema));
    }
}

/// The text the document keeps, else the writer's.
fn current_text(state: &CoreState) -> &str {
    let kept = state.open.as_ref();
    kept.and_then(|open| open.diagram.dbml_text.as_deref())
        .or(state.code.written_text.as_deref())
        .unwrap_or_default()
}

fn keep_text(state: &mut CoreState, text: String) {
    state.code.written_text = None;
    if let Some(open) = &mut state.open {
        open.diagram.dbml_text = Some(text);
    }
}

fn get_answer(state: &CoreState) -> Result<Value, CoreFailure> {
    answer_as_json(&DbmlGetResult {
        text: current_text(state).to_string(),
        text_revision: state.code.text_revision,
        diagnostics: state.code.diagnostics.clone(),
    })
}

fn answer_as_json(answer: &impl serde::Serialize) -> Result<Value, CoreFailure> {
    serde_json::to_value(answer).map_err(|error| {
        CoreFailure::new(
            ErrorCode::Internal,
            format!("The answer could not be written: {error}"),
        )
    })
}

impl CoreState {
    /// The reading that waiting requests need, given out once. One runs at a time: the next one
    /// reads the text with every edit made meanwhile.
    pub(crate) fn next_code_reading(&mut self) -> Option<OutsideCodeReading> {
        if !self.code.needs_reading() {
            return None;
        }
        write_text_if_needed(self);
        let text = current_text(self).to_string();
        let diagram = &self.open.as_ref()?.diagram;
        let previous_reading_id = self.code.known_reading;
        let schema_json = match previous_reading_id {
            Some(_) => None,
            None => Some(write_compact_json(&diagram.schema)),
        };
        let request = CodeReadingRequest {
            reading_id: self.code.start_reading(),
            previous_reading_id,
            dialect: diagram.dialect,
            name: diagram.name.clone(),
            description: diagram.description.clone(),
        };
        Some(OutsideCodeReading {
            request,
            text,
            schema_json,
        })
    }
}

/// Takes in the reading that came back and gives the messages it caused: events, then the answers
/// of the requests that waited for it.
pub(crate) fn finish_code_reading(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Vec<Value> {
    let cancelled = CoreFailure::new(
        ErrorCode::Cancelled,
        "The code was not read because another diagram was opened or the diagram was closed",
    );
    let mut answers: Vec<Value> = std::mem::take(&mut state.code.cancelled)
        .iter()
        .map(|request_id| failure_message(request_id, &cancelled))
        .collect();
    if let Some((started, answer)) = state.code.take_answer() {
        match answer {
            Ok(CodeReadingAnswer::Read(reading)) if !started.is_stale => {
                let errors: Vec<DbmlDiagnostic> = reading
                    .diagnostics
                    .iter()
                    .filter(|found| found.severity == DbmlSeverity::Error)
                    .cloned()
                    .collect();
                take_in_reading(state, environment, started, *reading, errors.is_empty());
                answers.extend(answer_waiting(state, started.text_revision, &Ok(errors)));
            }
            // Read again, now with the schema.
            Ok(_) => state.code.known_reading = None,
            Err(failure) => {
                state.code.known_reading = None;
                answers.extend(answer_waiting(state, started.text_revision, &Err(failure)));
            }
        }
    }
    let mut messages = state.take_events();
    messages.extend(answers);
    messages
}

/// Answers the requests a reading of the text at `read_revision` was for. When reading failed, a
/// `dbml.get` still gets the text (D4 of the code-mode plan).
fn answer_waiting(
    state: &mut CoreState,
    read_revision: u64,
    outcome: &Result<Vec<DbmlDiagnostic>, CoreFailure>,
) -> Vec<Value> {
    let is_current = state.code.text_revision == read_revision;
    let waiting = std::mem::take(&mut state.code.waiting);
    let mut answers = Vec::new();
    for request in waiting {
        let result = match (request.kind, outcome) {
            (CodeRequestKind::Get, Ok(_)) if !is_current => None,
            (CodeRequestKind::Get, _) => Some(get_answer(state)),
            _ if request.text_revision > read_revision => None,
            (CodeRequestKind::Edit, Err(failure)) => Some(Err(failure.clone())),
            (CodeRequestKind::Edit, Ok(errors)) => Some(answer_as_json(&DbmlEditResult {
                revision: state.revision,
                text_revision: request.text_revision,
                errors: errors.clone(),
            })),
        };
        match result {
            None => state.code.waiting.push(request),
            Some(Ok(result)) => {
                answers.push(success_message(&request.request_id, state.revision, result));
            }
            Some(Err(failure)) => answers.push(failure_message(&request.request_id, &failure)),
        }
    }
    answers
}

/// Changes the document as the text says, tells about the text, and writes a text again that
/// never matched its diagram.
fn take_in_reading(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    started: StartedReading,
    reading: CodeReading,
    is_good: bool,
) {
    let CodeReading {
        diagnostics,
        change,
        name,
        description,
    } = reading;
    state.code.known_reading = Some(started.reading_id);
    if is_good {
        let is_edited = started.edit_count > 0;
        let is_first_look = !std::mem::replace(&mut state.code.is_checked, true);
        let has_other_schema = !change.is_empty()
            && state.open.as_ref().is_some_and(|open| {
                // A diagram can hold what no text says; reading its own text is no change then.
                !started.has_schema || !says_the_same(&open.diagram.schema, &change, !is_edited)
            });
        if is_edited {
            if has_other_schema || name.is_some() || description.is_some() {
                let schema = if has_other_schema {
                    change
                } else {
                    SchemaChange::default()
                };
                let change = DocumentChange {
                    schema,
                    layout: LayoutChange::default(),
                    name,
                    description,
                };
                make_step(state, environment, change, started.edit_count);
            } else {
                state.code.settle_edits(started.edit_count);
            }
        } else if is_first_look && has_other_schema {
            write_text_again(state, environment);
        }
    }
    if state.code.text_revision == started.text_revision {
        let event = DbmlDiagnosticsEvent {
            diagnostics,
            text_revision: started.text_revision,
        };
        state.emit("dbml.diagnostics", &event);
        state.code.diagnostics = Some(event.diagnostics);
    }
}

/// Whether `schema` still reads as the same DBML once `change` is made, compared by name. The
/// order of its objects counts only when `is_any_order` is false.
fn says_the_same(schema: &SchemaSection, change: &SchemaChange, is_any_order: bool) -> bool {
    let mut change = change.clone();
    if is_any_order {
        change = change.without_order();
    }
    let mut after = schema.clone();
    change.apply(&mut after);
    write_dbml(schema) == write_dbml(&after)
}

/// Makes `change` as one undo step, with the edits of the text that led to it.
fn make_step(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    change: DocumentChange,
    edit_count: usize,
) {
    let (view, snap_step) = (state.view, state.code.snap_step);
    let Some(open) = &mut state.open else {
        return;
    };
    let diagram: &mut Diagram = &mut open.diagram;
    let mut touched = touched_ids(&change.schema, &diagram.schema);
    if change.name.is_some() || change.description.is_some() {
        touched.push(diagram.id.clone());
    }
    let schema = &change.schema;
    let is_schema_changed = schema.is_more_than_notes();
    let mut layout = LayoutChange::following(schema, &diagram.schema, &diagram.layout);
    let mut taken_back = change.apply(diagram);
    place_new_objects(diagram, view, snap_step, &mut layout);
    taken_back.layout = layout.apply(&mut diagram.layout);
    state.code.remember_document(diagram);
    let text = state.code.take_step(edit_count);
    state.history.record(HistoryEntry {
        label: STEP_LABEL.to_string(),
        merge_key: None,
        operations: Vec::new(),
        undo_steps: Vec::new(),
        created_ids: Vec::new(),
        touched: touched.clone(),
        schema_changed: is_schema_changed,
        code_step: Some(CodeStep {
            change: taken_back,
            text,
        }),
    });
    state.commit_code_change(&touched, is_schema_changed, environment);
}

/// Writes the kept text again from the diagram and warns about it. A file from a newer version
/// is never changed.
fn write_text_again(state: &mut CoreState, environment: &mut dyn CoreEnvironment) {
    let Some(open) = state.open.as_ref().filter(|open| !open.is_read_only) else {
        return;
    };
    let text = write_dbml(&open.diagram.schema);
    keep_text(state, text);
    state.code.forget_edits();
    state.code.text_changed();
    state.commit_text(environment);
    let event = DbmlRewrittenEvent {
        message: REWRITTEN_MESSAGE.to_string(),
        text_revision: state.code.text_revision,
    };
    state.emit("dbml.rewritten", &event);
}

/// Takes a step of code mode back.
pub(crate) fn undo_code_step(state: &mut CoreState, step: &mut CodeStep) {
    turn_code_step(state, step, StepDirection::Undo);
}

/// Makes an undone step of code mode again.
pub(crate) fn redo_code_step(state: &mut CoreState, step: &mut CodeStep) {
    turn_code_step(state, step, StepDirection::Redo);
}

/// Turns the document and the text one step, and tells the editor its edits.
fn turn_code_step(state: &mut CoreState, step: &mut CodeStep, direction: StepDirection) {
    let Some(open) = &mut state.open else {
        return;
    };
    step.change = std::mem::take(&mut step.change).apply(&mut open.diagram);
    state.code.remember_document(&open.diagram);
    if let Some(edit) = state.code.turn_step(&step.text, direction) {
        let text = current_text(state);
        let changes = edit.to_changes(text);
        let edited_text = edit.apply(text);
        keep_text(state, edited_text);
        state.code.text_changed();
        let event = DbmlEditsEvent {
            changes,
            text_revision: state.code.text_revision,
        };
        state.emit("dbml.edits", &event);
    }
}
