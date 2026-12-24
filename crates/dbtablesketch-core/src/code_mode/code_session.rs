//! How far the text of the open document was read, and what waits for a reading.

use serde_json::Value;

use super::{CodeReadingAnswer, TextEdit};
use crate::model::{Diagram, Dialect, Note};
use crate::protocol::{CoreFailure, DbmlDiagnostic};

/// A request that is answered once the text was read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum CodeRequestKind {
    /// `dbml.get`.
    Get,
    /// `dbml.edit`.
    Edit,
}

/// A request that waits for a reading of the text at `text_revision` or a later one.
#[derive(Debug)]
pub(super) struct WaitingRequest {
    pub request_id: Value,
    pub kind: CodeRequestKind,
    pub text_revision: u64,
}

/// The reading that is under way.
#[derive(Debug, Clone, Copy)]
pub(super) struct StartedReading {
    pub reading_id: u64,
    pub text_revision: u64,
    /// How many of `later_edits` the text had.
    pub edit_count: usize,
    /// Whether the schema went along, so the change starts from the document as it is.
    pub has_schema: bool,
    /// Whether an undo or redo changed the document since.
    pub is_stale: bool,
}

/// An undo step's edits of the text and where they belong. Texts are named by a number, since a
/// comment typed later changes the text without a step.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TextStep {
    text_before: u64,
    text_after: u64,
    /// What was edited without a step of its own between the step before and this one.
    edit_before: TextEdit,
    edit: TextEdit,
}

/// Which way a step goes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum StepDirection {
    /// Taken back.
    Undo,
    /// Made again.
    Redo,
}

/// Code mode's side of one session.
#[derive(Debug, Default)]
pub struct CodeSession {
    /// One more with each change of the text; `0` until it is first asked for.
    pub(super) text_revision: u64,
    /// The writer's text while the document keeps none.
    pub(super) written_text: Option<String>,
    /// What the last reading of this very text told; `None` when it was not read.
    pub(super) diagnostics: Option<Vec<DbmlDiagnostic>>,
    /// Whether the text was compared with the document it was opened with.
    pub(super) is_checked: bool,
    /// Whether the document changed in a way the text does not follow yet.
    pub(super) is_behind: bool,
    /// The reading whose schema is the document's.
    pub(super) known_reading: Option<u64>,
    pub(super) started_reading: Option<StartedReading>,
    pub(super) waiting: Vec<WaitingRequest>,
    /// Requests of a session that ended, to fail as cancelled.
    pub(super) cancelled: Vec<Value>,
    /// The grid of the last edit, for the places of new objects.
    pub(super) snap_step: Option<f64>,
    answer: Option<Result<CodeReadingAnswer, CoreFailure>>,
    started_request: Option<CodeRequestKind>,
    next_reading_id: u64,
    /// The text after the last undo step, by number.
    base_text: u64,
    last_text: u64,
    /// What was edited since then and changes nothing in the document.
    settled_edit: TextEdit,
    /// The edits after that, not read yet or read with errors.
    later_edits: Vec<TextEdit>,
    known_notes: Vec<Note>,
    known_dialect: Option<Dialect>,
}

/// `edit` as it is once `settled` and then `later` were made, and those two as they are after it.
fn move_behind(
    edit: &TextEdit,
    settled: &TextEdit,
    later: &TextEdit,
) -> Option<(TextEdit, TextEdit, TextEdit)> {
    let behind_settled = edit.after(settled)?;
    let moved_settled = settled.after(edit)?;
    let moved_later = later.after(&behind_settled)?;
    Some((behind_settled.after(later)?, moved_settled, moved_later))
}

impl CodeSession {
    /// The session after this one. Reading ids go on, so an answer to an old one is told apart.
    pub(crate) fn next_session(&mut self) -> Self {
        let mut ended = std::mem::take(self);
        let waiting = ended.waiting.drain(..).map(|request| request.request_id);
        ended.cancelled.extend(waiting);
        Self {
            cancelled: ended.cancelled,
            next_reading_id: ended.next_reading_id,
            ..Self::default()
        }
    }

    /// Notes that the request being handled is answered after a reading.
    pub(super) fn start_request(&mut self, kind: CodeRequestKind) {
        self.started_request = Some(kind);
    }

    /// Lets the request being handled wait when it started to; false when it did not.
    pub(crate) fn hold_started_request(&mut self, request_id: &Value) -> bool {
        let Some(kind) = self.started_request.take() else {
            return false;
        };
        self.waiting.push(WaitingRequest {
            request_id: request_id.clone(),
            kind,
            text_revision: self.text_revision,
        });
        true
    }

    /// Whether requests wait and no reading is under way.
    pub(crate) fn needs_reading(&self) -> bool {
        !self.waiting.is_empty() && self.started_reading.is_none()
    }

    /// Whether there is something to answer.
    pub(crate) fn has_answer(&self) -> bool {
        self.answer.is_some() || !self.cancelled.is_empty()
    }

    /// Starts a reading of the text as it is now and gives its id.
    pub(super) fn start_reading(&mut self) -> u64 {
        self.next_reading_id += 1;
        self.started_reading = Some(StartedReading {
            reading_id: self.next_reading_id,
            text_revision: self.text_revision,
            edit_count: self.later_edits.len(),
            has_schema: self.known_reading.is_none(),
            is_stale: false,
        });
        self.next_reading_id
    }

    /// Takes the answer of the reading under way; false, and dropped, for any other.
    pub(crate) fn receive_answer(
        &mut self,
        reading_id: u64,
        answer: Result<CodeReadingAnswer, CoreFailure>,
    ) -> bool {
        let is_awaited = self
            .started_reading
            .is_some_and(|started| started.reading_id == reading_id);
        if is_awaited {
            self.answer = Some(answer);
        }
        is_awaited
    }

    /// The answer that came in, with the reading it belongs to.
    pub(super) fn take_answer(
        &mut self,
    ) -> Option<(StartedReading, Result<CodeReadingAnswer, CoreFailure>)> {
        let answer = self.answer.take()?;
        Some((self.started_reading.take()?, answer))
    }

    /// Notes what the document has now, to see the next change of it.
    pub(super) fn remember_document(&mut self, diagram: &Diagram) {
        self.known_notes.clone_from(&diagram.schema.notes);
        self.known_dialect = Some(diagram.dialect);
    }

    /// A change of the document from outside the text. The writer's text is written again when it
    /// is next needed; a kept text is behind the document until its lines are changed too.
    pub(crate) fn document_changed(&mut self, diagram: &Diagram, is_schema_changed: bool) {
        // A change of notes alone is not told as one of the schema.
        let is_changed = is_schema_changed
            || self.known_dialect != Some(diagram.dialect)
            || self.known_notes != diagram.schema.notes;
        if self.text_revision == 0 || !is_changed {
            return;
        }
        self.remember_document(diagram);
        if diagram.dbml_text.is_none() {
            self.written_text = None;
            self.text_changed();
            self.known_reading = None;
        } else {
            self.is_behind = true;
        }
    }

    /// Counts a change of the text.
    pub(super) fn text_changed(&mut self) {
        self.text_revision += 1;
        self.diagnostics = None;
    }

    /// Adds an edit made to the text.
    pub(super) fn add_edit(&mut self, edit: TextEdit) {
        self.later_edits.push(edit);
        self.text_changed();
    }

    /// The first `edit_count` edits change nothing in the document.
    pub(super) fn settle_edits(&mut self, edit_count: usize) {
        let edits = self.later_edits.drain(..edit_count);
        self.settled_edit = edits.fold(std::mem::take(&mut self.settled_edit), |settled, edit| {
            settled.then(&edit)
        });
    }

    /// Makes an undo step of the first `edit_count` edits.
    pub(super) fn take_step(&mut self, edit_count: usize) -> TextStep {
        let edits = self.later_edits.drain(..edit_count);
        let edit = edits.fold(TextEdit::default(), |all, edit| all.then(&edit));
        let text_before = self.base_text;
        self.start_from_new_text();
        TextStep {
            text_before,
            text_after: self.base_text,
            edit_before: std::mem::take(&mut self.settled_edit),
            edit,
        }
    }

    fn start_from_new_text(&mut self) {
        self.last_text += 1;
        self.base_text = self.last_text;
    }

    /// Forgets the edits: the text was written anew.
    pub(super) fn forget_edits(&mut self) {
        self.start_from_new_text();
        self.later_edits.clear();
        self.settled_edit = TextEdit::default();
        self.known_reading = None;
    }

    /// The edit that takes a step's edit back or makes it again in the text as it is now. What was
    /// edited since stays. `None` when both changed the same place; then the text is behind the
    /// document.
    pub(super) fn turn_step(
        &mut self,
        step: &TextStep,
        direction: StepDirection,
    ) -> Option<TextEdit> {
        // The reader has another schema than the document from here on.
        self.known_reading = None;
        if let Some(started) = &mut self.started_reading {
            started.is_stale = true;
        }
        let turned = self.turned_edit(step, direction);
        if turned.is_none() {
            self.forget_edits();
            self.is_behind = true;
        }
        turned
    }

    fn turned_edit(&mut self, step: &TextStep, direction: StepDirection) -> Option<TextEdit> {
        let (awaited_text, next_text, edit, settled) = match direction {
            StepDirection::Undo => (
                step.text_after,
                step.text_before,
                step.edit.taken_back(),
                self.settled_edit.clone(),
            ),
            StepDirection::Redo => (
                step.text_before,
                step.text_after,
                step.edit.clone(),
                // The step was made after `edit_before`, so only what came since moves behind it.
                step.edit_before.taken_back().then(&self.settled_edit),
            ),
        };
        if self.base_text != awaited_text {
            return None;
        }
        let later_edits = self.later_edits.iter();
        let later = later_edits.fold(TextEdit::default(), |all, edit| all.then(edit));
        let (edit, settled, later) = move_behind(&edit, &settled, &later)?;
        self.base_text = next_text;
        self.settled_edit = match direction {
            StepDirection::Undo => step.edit_before.then(&settled),
            StepDirection::Redo => settled,
        };
        self.later_edits = if later.is_empty() {
            Vec::new()
        } else {
            vec![later]
        };
        Some(edit)
    }
}
