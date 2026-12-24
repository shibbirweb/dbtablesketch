//! The text follows the diagram (CM-04). A change on the canvas is answered at once and waits here
//! as a [`PendingText`]; the reader makes it edits of the text, and `dbml.edits` tells the editor.
//!
//! The edits are made for the last text that was read, which says what the document had before the
//! change. What was typed since is moved behind them, so neither is lost (CM-04.6). Undo and redo
//! need no reader: they turn the edits their step has.

use super::code_requests::{current_text, keep_text, tell_rewritten, write_text_if_needed};
use super::code_session::{StartedReading, StepDirection, StepText};
use super::{
    CodeReadingRequest, CodeWriting, OutsideCodeReading, SchemaChange, TextEdit, WrittenCode,
};
use crate::core::CoreEnvironment;
use crate::file_format::write_compact_json;
use crate::model::Id;
use crate::protocol::{DbmlDiagnostic, DbmlDiagnosticsEvent, DbmlEditsEvent, DbmlSeverity};
use crate::session::CoreState;

/// The warning of a text that could not follow a change by its lines.
const WRITTEN_WHOLE_MESSAGE: &str = "The code could not follow the last change line by line, so it was written again from the diagram. Comments in the old code are gone.";

/// A change of the document that the text does not have yet.
#[derive(Debug)]
pub(super) enum PendingText {
    /// The reader makes it edits.
    Write {
        change: SchemaChange,
        /// Where the edit belongs in the undo history; `None` when no step can have it.
        number: Option<u64>,
    },
    /// An undo or redo of steps that have their edits, or get them before it is their turn.
    Turn {
        change: SchemaChange,
        texts: Vec<StepText>,
        direction: StepDirection,
    },
}

/// Where a change of the document comes from.
#[derive(Debug)]
pub(crate) enum ChangeSource {
    /// A new step, the last one of the history.
    NewStep,
    /// A step of the history that has these texts.
    History(Vec<StepText>, StepDirection),
}

impl CoreState {
    /// Called before the document changes from outside the text: keeps the schema that the text
    /// says when the reader does not have it.
    pub(crate) fn prepare_text_for_change(&mut self) {
        let Some(open) = &self.open else {
            return;
        };
        if open.diagram.dbml_text.is_none() || open.is_read_only {
            return;
        }
        if !self.code.knows_document() {
            self.code.remember_document(&open.diagram);
        }
        // The reading under way takes the place of the one before it.
        let is_reading = self.code.started_reading.is_some();
        let has_reading = self.code.known_reading.is_some() && !is_reading;
        if self.code.pending.is_empty() && self.code.base_schema.is_none() && !has_reading {
            self.code.base_schema = Some(Box::new(open.diagram.schema.clone()));
        }
    }

    /// Notes a change of the document from outside the text. The writer's text is written again
    /// when it is next needed; a kept text follows.
    pub(crate) fn document_changed(
        &mut self,
        touched: &[Id],
        is_schema_changed: bool,
        source: ChangeSource,
    ) {
        let Some(open) = &self.open else {
            return;
        };
        let keeps_text = open.diagram.dbml_text.is_some();
        if self.code.text_revision == 0 && !keeps_text {
            return;
        }
        let change = self
            .code
            .change_since_known(&open.diagram, touched, is_schema_changed);
        // A step can change the text and only the diagram's name.
        let is_text_step = matches!(&source, ChangeSource::History(texts, _) if !texts.is_empty());
        let Some(change) = change.or_else(|| is_text_step.then(SchemaChange::default)) else {
            return;
        };
        if !keeps_text {
            self.code.written_text = None;
            self.code.text_changed();
            self.code.forget_reading();
            return;
        }
        self.code.is_paused = false;
        if let Some(started) = &mut self.code.started_reading
            && started.written_count == 0
        {
            // What it reads belongs to the document before this change.
            started.is_stale = true;
            self.code.forget_reading();
        }
        let pending = match source {
            ChangeSource::NewStep => {
                let number = self.code.next_step_number();
                self.history.add_text(number);
                PendingText::Write {
                    change,
                    number: Some(number),
                }
            }
            ChangeSource::History(texts, direction) => PendingText::Turn {
                change,
                texts,
                direction,
            },
        };
        self.code.pending.push(pending);
        self.turn_pending_steps();
    }

    /// Makes the undos and redos at the front of the queue in the text. One that cannot be made,
    /// since the same place was edited, becomes a change for the reader.
    fn turn_pending_steps(&mut self) {
        let is_writing =
            (self.code.started_reading).is_some_and(|started| started.written_count > 0);
        while !is_writing && matches!(self.code.pending.first(), Some(PendingText::Turn { .. })) {
            let PendingText::Turn {
                change,
                texts,
                direction,
            } = self.code.pending.remove(0)
            else {
                return;
            };
            let new_steps = &self.code.new_steps;
            let steps: Option<Vec<_>> = texts
                .into_iter()
                .map(|text| {
                    let made = || new_steps.iter().find(|(number, _)| *number == text.number);
                    text.step.or_else(|| Some(made()?.1.clone()))
                })
                .collect();
            let steps = steps.filter(|steps| !steps.is_empty());
            let edit = steps.and_then(|steps| self.code.turn_steps(&steps, direction));
            let Some(edit) = edit else {
                let number = None;
                self.code
                    .pending
                    .insert(0, PendingText::Write { change, number });
                return;
            };
            if let Some(base_schema) = &mut self.code.base_schema {
                change.clone().apply(base_schema);
            }
            if self.code.known_reading.is_some() {
                self.code.known_changes.push(change);
            }
            self.make_edit(&edit);
        }
        if self.code.pending.is_empty() {
            self.code.new_steps.clear();
            self.code.base_schema = None;
        }
    }

    /// Changes the kept text and tells the editor.
    fn make_edit(&mut self, edit: &TextEdit) {
        if edit.is_empty() {
            return;
        }
        let text = current_text(self);
        let changes = edit.to_changes(text);
        let edited_text = edit.apply(text);
        keep_text(self, edited_text);
        self.code.text_changed();
        let event = DbmlEditsEvent {
            changes,
            text_revision: self.code.text_revision,
        };
        self.emit("dbml.edits", &event);
    }

    /// What the reader has to do next, given out once. One reading runs at a time: first the text
    /// follows the diagram, then what was typed is read.
    pub(crate) fn next_code_reading(&mut self) -> Option<OutsideCodeReading> {
        if !self.code.needs_reading() {
            return None;
        }
        write_text_if_needed(self);
        let is_first_look = !self.code.is_checked;
        let writing = self.code.needs_writing().then(|| CodeWriting {
            changes: self.take_changes_to_write(),
            is_first_look: is_first_look && self.code.base_schema.is_some(),
        });
        let mut text = current_text(self).to_string();
        if writing.is_some() {
            // The edits are made for the text that says what the document had.
            text = self.code.unread_edit().taken_back().apply(&text);
        }
        let diagram = &self.open.as_ref()?.diagram;
        let previous_reading_id = self.code.known_reading;
        let schema_json = match (previous_reading_id, &self.code.base_schema) {
            (Some(_), _) => None,
            (None, Some(base_schema)) if writing.is_some() => {
                Some(write_compact_json(&**base_schema))
            }
            (None, _) => Some(write_compact_json(&diagram.schema)),
        };
        let written_count = writing.as_ref().map_or(0, |writing| writing.changes.len());
        let request = CodeReadingRequest {
            reading_id: self.code.start_reading(written_count),
            previous_reading_id,
            known_changes: self.code.known_changes.clone(),
            writing,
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

    /// The changes at the front of the queue. When nobody has the schema before them (the reader
    /// was replaced), they are one: the text is compared with the document as it is, and an undo of
    /// them compares again.
    fn take_changes_to_write(&mut self) -> Vec<SchemaChange> {
        if self.code.known_reading.is_none() && self.code.base_schema.is_none() {
            self.code.pending = vec![PendingText::Write {
                change: SchemaChange::default(),
                number: None,
            }];
        }
        let changes = self.code.pending.iter().map_while(|pending| match pending {
            PendingText::Write { change, .. } => Some(change.clone()),
            PendingText::Turn { .. } => None,
        });
        changes.collect()
    }
}

/// Makes the reader's edits in the text, gives them to their undo steps and goes on with the
/// queue. Gives the errors of the text when nothing is left to do, for the requests that wait.
pub(super) fn take_in_edits(
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
    started: StartedReading,
    written: WrittenCode,
) -> Option<Vec<DbmlDiagnostic>> {
    state.code.know_reading(started.reading_id);
    state.code.is_checked = true;
    state.code.base_schema = None;
    let count = started.written_count.min(state.code.pending.len());
    let changes: Vec<PendingText> = state.code.pending.drain(..count).collect();
    let mut all_edits = TextEdit::default();
    for (change, edit) in changes.into_iter().zip(written.edits) {
        let (step, edit) = state.code.take_written_edit(edit);
        if let PendingText::Write {
            number: Some(number),
            ..
        } = change
        {
            state.history.set_text(number, &step);
            state.code.new_steps.push((number, step));
        }
        all_edits = all_edits.then(&edit);
    }
    if !all_edits.is_empty() {
        state.make_edit(&all_edits);
        state.commit_text(environment);
    }
    if written.is_written_again {
        tell_rewritten(state, WRITTEN_WHOLE_MESSAGE);
    }
    let is_text_read = state.code.unread_edit().is_empty();
    let revision = state.code.text_revision;
    state.turn_pending_steps();
    let is_done = state.code.pending.is_empty() && state.code.text_revision == revision;
    if !is_text_read || !is_done {
        return None;
    }
    let event = DbmlDiagnosticsEvent {
        diagnostics: written.diagnostics,
        text_revision: revision,
    };
    state.emit("dbml.diagnostics", &event);
    let errors = event.diagnostics.iter();
    let errors = errors.filter(|found| found.severity == DbmlSeverity::Error);
    let errors = errors.cloned().collect();
    state.code.diagnostics = Some(event.diagnostics);
    Some(errors)
}
