//! The text follows the diagram (CM-04). A change on the canvas is answered at once and waits here
//! as a [`PendingText`]; the reader makes it edits of the text, and `dbml.edits` tells the editor.
//!
//! The edits are made for the last text that was read, which says what the document had before the
//! change. What was typed since is moved behind them, so neither is lost (CM-04.6). Undo and redo
//! need no reader: they turn the edits their step has.

use super::code_requests::{current_text, keep_text, tell_rewritten, write_text_if_needed};
use super::code_session::{CodeSession, StartedReading, StepDirection, StepText};
use super::syntax_comment::shown_text;
use super::{
    CodeReadingRequest, CodeWriting, DiagramChange, OutsideCodeReading, TextEdit, WrittenCode,
};
use crate::core::CoreEnvironment;
use crate::file_format::write_compact_json;
use crate::model::{CodeRelationships, Id};
use crate::protocol::{DbmlDiagnostic, DbmlDiagnosticsEvent, DbmlEditsEvent, DbmlSeverity};
use crate::session::CoreState;

/// The warning of a text that could not follow a change by its lines.
const WRITTEN_WHOLE_MESSAGE: &str = "The code could not follow the last change line by line, so it was written again from the diagram. Comments in the old code are gone.";

/// How many changes one reading makes edits of. Each reads the text again, and a reading that takes
/// too long is stopped.
const MOST_CHANGES_IN_ONE_READING: usize = 10;

/// A change of the document that the text does not have yet.
#[derive(Debug)]
pub(super) enum PendingText {
    /// The reader makes it edits.
    Write {
        change: DiagramChange,
        /// Where the edit belongs in the undo history; `None` when no step can have it.
        number: Option<u64>,
    },
    /// An undo or redo of steps that have their edits, or get them before it is their turn.
    Turn {
        change: DiagramChange,
        texts: Vec<StepText>,
        direction: StepDirection,
    },
}

impl CodeSession {
    /// The new places of relationships among the changes that wait, oldest first.
    fn waiting_choices(&self) -> impl Iterator<Item = CodeRelationships> {
        self.pending.iter().filter_map(|pending| match pending {
            PendingText::Write { change, .. } | PendingText::Turn { change, .. } => {
                change.code_relationships
            }
        })
    }
}

/// Where a change of the document comes from.
#[derive(Debug)]
pub(crate) enum ChangeSource {
    /// A new step, the last one of the history. A document that took the place of the open one can
    /// have brought its own text.
    NewStep(Option<String>),
    /// An import into an empty diagram, which takes its text as the code.
    ImportedText(String),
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

    /// Notes a change of the document from outside the text, which follows it: at once when an
    /// editor shows it, else when it is next needed.
    pub(crate) fn document_changed(
        &mut self,
        touched: &[Id],
        is_schema_changed: bool,
        source: ChangeSource,
    ) {
        let source = match source {
            ChangeSource::NewStep(Some(text)) => {
                self.take_other_text(text);
                return;
            }
            ChangeSource::ImportedText(text) => {
                self.take_imported_text(text);
                return;
            }
            source => source,
        };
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
        let Some(change) = change.or_else(|| is_text_step.then(DiagramChange::default)) else {
            return;
        };
        self.code.is_paused = false;
        if let Some(started) = &mut self.code.started_reading
            && started.written_count == 0
        {
            // What it reads belongs to the document before this change.
            started.is_stale = true;
            self.code.forget_reading();
        }
        if !keeps_text {
            // The writer's text has no `Project`.
            if change.schema.is_empty() && change.code_relationships.is_none() {
                return;
            }
            if self.code.is_followed && self.code.written_text.is_some() {
                self.code.is_written_text_due = true;
                if self.code.known_reading.is_some() {
                    self.code.known_changes.push(change);
                }
            } else {
                self.code.written_text = None;
                self.code.text_changed();
                self.code.forget_reading();
            }
            return;
        }
        let pending = match source {
            ChangeSource::NewStep(_) | ChangeSource::ImportedText(_) => {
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

    /// Whether [`CoreState::follow_with_written_text`] has something to do.
    pub(crate) fn is_written_text_due(&self) -> bool {
        self.code.is_written_text_due
    }

    /// Writes the text of a document that keeps none again after a change, and tells the editor
    /// which lines differ. The dispatcher calls it before the next request, so none meets an older
    /// text.
    pub(crate) fn follow_with_written_text(&mut self) {
        if !std::mem::take(&mut self.code.is_written_text_due) {
            return;
        }
        let Some(open) = &self.open else {
            return;
        };
        let text = shown_text(&open.diagram);
        let text_before = self.code.written_text.replace(text).unwrap_or_default();
        let edit = TextEdit::between(&text_before, current_text(self));
        if !edit.is_empty() {
            self.code.text_changed();
            self.tell_edit(&edit, &text_before);
        }
    }

    /// Takes the DBML text that was imported into a diagram without objects, exactly as it is
    /// (CM-09.2). It is compared with the diagram as the text of an opened file is, so one with a
    /// mistake stays too.
    fn take_imported_text(&mut self, text: String) {
        if let Some(open) = &mut self.open {
            // An undo gives back what an editor showed, or nothing, which says as much as no text.
            let shown_text = self.code.written_text.take();
            let text_before = &mut open.diagram.dbml_text;
            text_before.get_or_insert_with(|| shown_text.unwrap_or_default());
        }
        self.replace_text(text);
        self.code.is_checked = false;
    }

    /// Takes the text of the document that took the place of the open one (a restored version),
    /// with its comments.
    fn take_other_text(&mut self, text: String) {
        self.replace_text(text);
        // A saved text can be behind its own diagram, so the reader looks at both.
        self.code.is_checked = true;
        self.code.pending = vec![PendingText::Write {
            change: DiagramChange::default(),
            number: None,
        }];
    }

    /// Puts `text` in the place of the kept one. It belongs to the undo step of the change that
    /// brought it.
    fn replace_text(&mut self, text: String) {
        let Some(open) = &self.open else {
            return;
        };
        let has_step = open.diagram.dbml_text.is_some()
            && self.code.pending.is_empty()
            && self.code.unread_edit().is_empty();
        let edit = TextEdit::between(current_text(self), &text);
        self.make_edit(&edit);
        keep_text(self, text);
        self.code.is_written_text_due = false;
        self.code.abandon_reading();
        let number = self.code.next_step_number();
        self.history.add_text(number);
        if has_step {
            let step = self.code.step_of(edit);
            self.history.set_text(number, &step);
        } else {
            // An undo compares the text with the diagram.
            self.code.forget_edits();
        }
        if let Some(open) = &self.open {
            self.code.remember_document(&open.diagram);
        }
        self.code.is_paused = false;
        self.code.pending.clear();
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
                change.schema.clone().apply(base_schema);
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
        let text = current_text(self).to_owned();
        keep_text(self, edit.apply(&text));
        self.code.text_changed();
        self.tell_edit(edit, &text);
    }

    /// Tells the editor, when there is one, about an edit that was made in `text_before`.
    fn tell_edit(&mut self, edit: &TextEdit, text_before: &str) {
        if self.code.is_followed {
            let event = DbmlEditsEvent {
                changes: edit.to_changes(text_before),
                text_revision: self.code.text_revision,
            };
            self.emit("dbml.edits", &event);
        }
    }

    /// What the reader has to do next, given out once. One reading runs at a time: first the text
    /// follows the diagram, then what was typed is read.
    pub(crate) fn next_code_reading(&mut self) -> Option<OutsideCodeReading> {
        if !self.code.needs_reading() {
            return None;
        }
        write_text_if_needed(self);
        let is_first_look = !self.code.is_checked;
        // The changes before a waiting choice still follow the other one.
        let code_relationships = match self.code.waiting_choices().next() {
            Some(choice) => choice.other(),
            None => self.open.as_ref()?.diagram.settings.code_relationships,
        };
        let writing = self.code.needs_writing().then(|| CodeWriting {
            changes: self.take_changes_to_write(),
            is_first_look: is_first_look && self.code.base_schema.is_some(),
            code_relationships,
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
            is_formatting: false,
            finding: None,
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
    fn take_changes_to_write(&mut self) -> Vec<DiagramChange> {
        if self.code.known_reading.is_none() && self.code.base_schema.is_none() {
            let change = DiagramChange {
                code_relationships: self.code.waiting_choices().last(),
                ..DiagramChange::default()
            };
            let number = None;
            self.code.pending = vec![PendingText::Write { change, number }];
        }
        let changes = self.code.pending.iter().map_while(|pending| match pending {
            PendingText::Write { change, .. } => Some(change.clone()),
            PendingText::Turn { .. } => None,
        });
        changes.take(MOST_CHANGES_IN_ONE_READING).collect()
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
        let is_new_step = matches!(
            change,
            PendingText::Write {
                number: Some(_),
                ..
            }
        );
        if !is_new_step && edit.is_empty() {
            continue;
        }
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
