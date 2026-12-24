//! `dbml.get` and `dbml.edit` (`09-core-interface.md`, Code mode), and what a reading of the text
//! does to the document.

use serde_json::{Map, Value, json};

use super::code_finding::dbml_locate_request;
use super::code_formatting::dbml_format_request;
use super::code_session::{CodeRequestKind, StartedReading};
use super::document_change::touched_ids;
use super::new_object_places::place_new_objects;
use super::text_sync::take_in_edits;
use super::{
    CodeReading, CodeReadingAnswer, DocumentChange, LayoutChange, SchemaChange, StepText, TextEdit,
};
use crate::core::{CoreEnvironment, RequestHandler};
use crate::dbml::{settle_key_columns, write_dbml_as};
use crate::editing::HistoryEntry;
use crate::model::Diagram;
use crate::protocol::request_types::{DbmlEditPayload, DbmlEditResult, DbmlGetResult};
use crate::protocol::{
    CoreFailure, DbmlDiagnostic, DbmlDiagnosticsEvent, DbmlRewrittenEvent, DbmlSeverity, ErrorCode,
    failure_message, success_message,
};
use crate::session::CoreState;
use crate::tools::require_snap_step;

/// The code mode requests by name, for the core's request registry.
pub const CODE_REQUESTS: [(&str, RequestHandler); 5] = [
    ("dbml.get", dbml_get_request),
    ("dbml.edit", dbml_edit_request),
    ("dbml.close", dbml_close_request),
    ("dbml.format", dbml_format_request),
    ("dbml.locate", dbml_locate_request),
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
    state.code.is_followed = true;
    write_text_if_needed(state);
    if state.code.diagnostics.is_some() && state.code.pending.is_empty() {
        return get_answer(state);
    }
    state.code.start_request(CodeRequestKind::Get);
    Ok(Value::Null)
}

/// No editor shows the text any more, so it waits with the next changes until it is needed.
fn dbml_close_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    state.require_document()?;
    state.code.is_followed = false;
    Ok(json!({}))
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
    require_text_revision(state, edit.editor_revision)?;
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

/// Refuses a request for another text than the one there is.
pub(super) fn require_text_revision(
    state: &CoreState,
    editor_revision: u64,
) -> Result<(), CoreFailure> {
    let text_revision = state.code.text_revision;
    if editor_revision == text_revision {
        return Ok(());
    }
    Err(CoreFailure::with_details(
        ErrorCode::Conflict,
        "The code changed since this edit was made. Get it again with dbml.get",
        Map::from_iter([("text_revision".to_string(), json!(text_revision))]),
    ))
}

/// Writes the document's text when it keeps none and none was written since its last change.
pub(super) fn write_text_if_needed(state: &mut CoreState) {
    let Some(open) = &state.open else {
        return;
    };
    if state.code.text_revision == 0 {
        state.code.text_revision = 1;
        if !state.code.knows_document() {
            state.code.remember_document(&open.diagram);
        }
    }
    if open.diagram.dbml_text.is_none() && state.code.written_text.is_none() {
        state.code.written_text = Some(write_dbml_as(
            &open.diagram.schema,
            open.diagram.settings.code_relationships,
        ));
    }
}

/// The text the document keeps, else the writer's.
pub(super) fn current_text(state: &CoreState) -> &str {
    let kept = state.open.as_ref();
    kept.and_then(|open| open.diagram.dbml_text.as_deref())
        .or(state.code.written_text.as_deref())
        .unwrap_or_default()
}

pub(super) fn keep_text(state: &mut CoreState, text: String) {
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

pub(super) fn answer_as_json(answer: &impl serde::Serialize) -> Result<Value, CoreFailure> {
    serde_json::to_value(answer).map_err(|error| {
        CoreFailure::new(
            ErrorCode::Internal,
            format!("The answer could not be written: {error}"),
        )
    })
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
            Ok(CodeReadingAnswer::Written(written)) => {
                if let Some(errors) = take_in_edits(state, environment, started, *written) {
                    let revision = state.code.text_revision;
                    answers.extend(answer_waiting(state, revision, &Ok(errors)));
                }
            }
            Ok(CodeReadingAnswer::DoesNotMatch) => {
                state.code.pending.clear();
                state.code.is_checked = true;
                write_text_again(state, environment);
            }
            // The text wins once its mistakes are mended.
            Ok(CodeReadingAnswer::CannotWrite) => {
                state.code.pending.clear();
                state.code.is_checked = true;
                state.code.forget_reading();
            }
            // Read again, now with the schema.
            Ok(_) => state.code.forget_reading(),
            Err(failure) => {
                state.code.forget_reading();
                state.code.is_paused = true;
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
    state.code.know_reading(started.reading_id);
    // The reader can know an older name than the one an undo brought back.
    let diagram = state.open.as_ref().map(|open| &open.diagram);
    let name = name.filter(|name| diagram.is_none_or(|diagram| diagram.name != *name));
    let description =
        description.filter(|text| diagram.is_none_or(|diagram| diagram.description != *text));
    if is_good {
        let is_edited = started.edit_count > 0;
        let is_first_look = !std::mem::replace(&mut state.code.is_checked, true);
        let has_other_schema = !change.is_empty()
            && state.open.as_ref().is_some_and(|open| {
                // A diagram can hold what no text says; reading its own text is no change then.
                !started.has_schema || !says_the_same(&open.diagram, &change, !is_edited)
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

/// Whether the diagram still reads as the same DBML once `change` is made, compared by name. The
/// order of its objects counts only when `is_any_order` is false.
fn says_the_same(diagram: &Diagram, change: &SchemaChange, is_any_order: bool) -> bool {
    let mut change = change.clone();
    if is_any_order {
        change = change.without_order();
    }
    let mut after = diagram.schema.clone();
    change.apply(&mut after);
    let mut before = diagram.schema.clone();
    let tables = before.tables.iter_mut().chain(&mut after.tables);
    tables.for_each(settle_key_columns);
    let text_of = |schema| write_dbml_as(schema, diagram.settings.code_relationships);
    text_of(&before) == text_of(&after)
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
    let number = state.code.next_step_number();
    state.history.record(HistoryEntry {
        label: STEP_LABEL.to_string(),
        merge_key: None,
        operations: Vec::new(),
        undo_steps: Vec::new(),
        created_ids: Vec::new(),
        touched: touched.clone(),
        schema_changed: is_schema_changed,
        code_change: Some(taken_back),
        texts: vec![StepText {
            number,
            step: Some(text),
        }],
    });
    state.commit_code_change(&touched, is_schema_changed, environment);
}

/// Writes the kept text again from the diagram and warns about it. A file from a newer version
/// is never changed.
pub(super) fn write_text_again(state: &mut CoreState, environment: &mut dyn CoreEnvironment) {
    let Some(open) = state.open.as_ref().filter(|open| !open.is_read_only) else {
        return;
    };
    let text = write_dbml_as(
        &open.diagram.schema,
        open.diagram.settings.code_relationships,
    );
    keep_text(state, text);
    state.code.forget_edits();
    state.code.text_changed();
    state.commit_text(environment);
    tell_rewritten(state, REWRITTEN_MESSAGE);
}

/// Warns that the whole text was written again.
pub(super) fn tell_rewritten(state: &mut CoreState, message: &str) {
    let event = DbmlRewrittenEvent {
        message: message.to_string(),
        text_revision: state.code.text_revision,
    };
    state.emit("dbml.rewritten", &event);
}
