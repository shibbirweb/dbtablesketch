//! How far the text of the open document was read, and what waits for a reading.

use serde_json::Value;

use super::schema_change::{OrderHashes, order_hashes};
use super::text_sync::PendingText;
use super::{CodeReadingAnswer, DiagramChange, SchemaChange, TextEdit};
use crate::model::{CodeRelationships, Diagram, Dialect, Id, Note, SchemaSection};
use crate::protocol::{CoreFailure, DbmlDiagnostic, DbmlSeverity};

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
    /// Whether the document changed since from outside the text.
    pub is_stale: bool,
    /// How many of `pending` it makes edits of; `0` only reads the text.
    pub written_count: usize,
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

/// The text's side of a change in an undo step. A change on the canvas gets its edit later, so it
/// is known by a number until then.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StepText {
    /// The number of the change.
    pub number: u64,
    /// Its edit, once there is one.
    pub step: Option<TextStep>,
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
    /// Whether an editor shows the text: from a `dbml.get` to `dbml.close`. Then the text follows
    /// every change at once, else before it is next needed (D3 of the code-mode plan).
    pub(super) is_followed: bool,
    /// The writer's text while the document keeps none.
    pub(super) written_text: Option<String>,
    /// Whether the document changed since `written_text` was written, and an editor shows that.
    pub(super) is_written_text_due: bool,
    /// What the last reading of this very text told; `None` when it was not read.
    pub(super) diagnostics: Option<Vec<DbmlDiagnostic>>,
    /// Whether the text was compared with the document it was opened with.
    pub(super) is_checked: bool,
    /// The changes of the document that the text does not have yet, oldest first.
    pub(super) pending: Vec<PendingText>,
    /// Whether `pending` waits for the next request, since making edits of it failed.
    pub(super) is_paused: bool,
    /// The reading whose schema, with `known_changes`, is the document's before `pending`.
    pub(super) known_reading: Option<u64>,
    pub(super) known_changes: Vec<DiagramChange>,
    /// The document's schema before `pending`, kept when there is no reading of it.
    pub(super) base_schema: Option<Box<SchemaSection>>,
    /// The edits made since `pending` was last empty, by number.
    pub(super) new_steps: Vec<(u64, TextStep)>,
    pub(super) started_reading: Option<StartedReading>,
    pub(super) waiting: Vec<WaitingRequest>,
    /// Requests, as they came, that go on once the text and the diagram say the same.
    pub(super) waiting_for_text: Vec<Value>,
    /// Whether the request being handled goes to `waiting_for_text`.
    is_request_held: bool,
    /// Whether requests go on with a text that is behind.
    is_waiting_over: bool,
    /// Requests of a session that ended, to fail as cancelled.
    pub(super) cancelled: Vec<Value>,
    /// The grid of the last edit, for the places of new objects.
    pub(super) snap_step: Option<f64>,
    answer: Option<Result<CodeReadingAnswer, CoreFailure>>,
    started_request: Option<CodeRequestKind>,
    last_reading_id: u64,
    /// The text after the last undo step, by number.
    base_text: u64,
    last_text: u64,
    /// What was edited since then and changes nothing in the document.
    settled_edit: TextEdit,
    /// The edits after that, not read yet or read with errors.
    later_edits: Vec<TextEdit>,
    last_step_number: u64,
    known_notes: Vec<Note>,
    known_dialect: Option<Dialect>,
    known_code_relationships: CodeRelationships,
    known_name: String,
    known_description: String,
    known_orders: OrderHashes,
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
        let held = ended.waiting_for_text.iter();
        ended
            .cancelled
            .extend(held.map(|message| message["id"].clone()));
        Self {
            cancelled: ended.cancelled,
            last_reading_id: ended.last_reading_id,
            ..Self::default()
        }
    }

    /// Notes that the request being handled is answered after a reading.
    pub(super) fn start_request(&mut self, kind: CodeRequestKind) {
        self.is_paused = false;
        self.started_request = Some(kind);
    }

    /// Whether the text says something else than the diagram, and that can still change: a change
    /// or something typed was not taken in yet.
    pub(crate) fn is_text_behind(&self) -> bool {
        let mut waiting = self.waiting.iter();
        let is_edit_read = !waiting.any(|request| request.kind == CodeRequestKind::Edit);
        !self.is_waiting_over && !(is_edit_read && (self.pending.is_empty() || self.is_paused))
    }

    /// Lets the request being handled wait while the text is behind; false when it is not. The
    /// handler is called again once the wait is over.
    pub(crate) fn wait_for_text(&mut self) -> bool {
        self.is_request_held = self.is_text_behind();
        self.is_request_held
    }

    /// Whether a request waits for the text.
    pub(crate) fn has_request_waiting_for_text(&self) -> bool {
        !self.waiting_for_text.is_empty()
    }

    /// Lets requests go on while the text is behind, or not any more.
    pub(crate) fn stop_waiting(&mut self, is_waiting_over: bool) {
        self.is_waiting_over = is_waiting_over;
    }

    /// The requests that waited for the text and can go on.
    pub(crate) fn take_requests_to_go_on(&mut self) -> Vec<Value> {
        if self.is_text_behind() {
            return Vec::new();
        }
        std::mem::take(&mut self.waiting_for_text)
    }

    /// Lets the request being handled wait when it started to; false when it did not.
    pub(crate) fn hold_started_request(&mut self, request_id: &Value, message: &Value) -> bool {
        if std::mem::take(&mut self.is_request_held) {
            self.waiting_for_text.push(message.clone());
            return true;
        }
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

    /// Whether the text has to be read or to follow the diagram, and no reading is under way.
    pub(crate) fn needs_reading(&self) -> bool {
        // An editor hears what there is to tell about every text it shows.
        let is_untold = self.is_followed && self.diagnostics.is_none() && !self.is_paused;
        self.started_reading.is_none()
            && !self.is_written_text_due
            && (!self.waiting.is_empty() || self.needs_writing() || is_untold)
    }

    /// Whether changes wait that become edits now: when somebody can see or keep the text.
    pub(super) fn needs_writing(&self) -> bool {
        let is_needed =
            self.is_followed || !self.waiting.is_empty() || !self.waiting_for_text.is_empty();
        is_needed && !self.pending.is_empty() && !self.is_paused
    }

    /// Whether there is something to answer.
    pub(crate) fn has_answer(&self) -> bool {
        self.answer.is_some() || !self.cancelled.is_empty()
    }

    /// Starts a reading of the text as it is now, or the edits for `written_count` changes, and
    /// gives its id.
    pub(super) fn start_reading(&mut self, written_count: usize) -> u64 {
        let reading_id = self.next_reading_id();
        self.started_reading = Some(StartedReading {
            reading_id,
            text_revision: self.text_revision,
            edit_count: self.later_edits.len(),
            has_schema: self.known_reading.is_none(),
            is_stale: false,
            written_count,
        });
        reading_id
    }

    /// A name for what the reader is asked to do.
    pub(super) fn next_reading_id(&mut self) -> u64 {
        self.last_reading_id += 1;
        self.last_reading_id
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

    /// Drops the reading under way and its answer.
    pub(super) fn abandon_reading(&mut self) {
        self.started_reading = None;
        self.answer = None;
        self.forget_reading();
    }

    /// The answer that came in, with the reading it belongs to.
    pub(super) fn take_answer(
        &mut self,
    ) -> Option<(StartedReading, Result<CodeReadingAnswer, CoreFailure>)> {
        let answer = self.answer.take()?;
        Some((self.started_reading.take()?, answer))
    }

    /// Notes what the document has now, once the text says it too.
    pub(super) fn remember_document(&mut self, diagram: &Diagram) {
        self.see_document(diagram);
        self.base_schema = None;
    }

    /// Notes what the document has now, to see the next change of it.
    fn see_document(&mut self, diagram: &Diagram) {
        self.known_notes.clone_from(&diagram.schema.notes);
        self.known_dialect = Some(diagram.dialect);
        self.known_code_relationships = diagram.settings.code_relationships;
        self.known_name.clone_from(&diagram.name);
        self.known_description.clone_from(&diagram.description);
        self.known_orders = order_hashes(&diagram.schema);
    }

    /// Whether the document was looked at since it was opened.
    pub(super) fn knows_document(&self) -> bool {
        self.known_dialect.is_some()
    }

    /// The change of the document from outside the text that touched these ids; `None` when the
    /// text says nothing of it.
    pub(super) fn change_since_known(
        &mut self,
        diagram: &Diagram,
        touched: &[Id],
        is_schema_changed: bool,
    ) -> Option<DiagramChange> {
        // A change of notes alone is not told as one of the schema.
        let is_changed = is_schema_changed
            || self.known_dialect != Some(diagram.dialect)
            || self.known_notes != diagram.schema.notes;
        let is_other = |known: &str, text: &String| (known != text).then(|| text.clone());
        let code_relationships = diagram.settings.code_relationships;
        let mut change = DiagramChange {
            schema: SchemaChange::default(),
            name: is_other(&self.known_name, &diagram.name),
            description: is_other(&self.known_description, &diagram.description),
            code_relationships: (self.known_code_relationships != code_relationships)
                .then_some(code_relationships),
        };
        if is_changed {
            change.schema = SchemaChange::of_touched(&diagram.schema, touched, &self.known_orders);
        } else if change == DiagramChange::default() {
            return None;
        }
        self.see_document(diagram);
        Some(change)
    }

    /// Whether the last reading of this very text found a mistake.
    pub(crate) fn has_errors(&self) -> bool {
        let mut diagnostics = self.diagnostics.iter().flatten();
        diagnostics.any(|found| found.severity == DbmlSeverity::Error)
    }

    /// The reader's last reading is no use any more.
    pub(super) fn forget_reading(&mut self) {
        self.known_reading = None;
        self.known_changes.clear();
    }

    /// The reading `reading_id` is the document's.
    pub(super) fn know_reading(&mut self, reading_id: u64) {
        self.known_reading = Some(reading_id);
        self.known_changes.clear();
    }

    /// A number for the text's side of a change.
    pub(super) fn next_step_number(&mut self) -> u64 {
        self.last_step_number += 1;
        self.last_step_number
    }

    /// The edits not read yet, as one.
    pub(super) fn unread_edit(&self) -> TextEdit {
        let later_edits = self.later_edits.iter();
        later_edits.fold(TextEdit::default(), |all, edit| all.then(edit))
    }

    /// Takes in the edit of the text as it was before the unread edits, and gives it as it is
    /// behind them. Where both change the same place, what was typed stays.
    pub(super) fn take_written_edit(&mut self, edit: TextEdit) -> (TextStep, TextEdit) {
        let unread = self.unread_edit();
        let behind_unread = edit.after_where_free(&unread);
        let new_unread = edit.taken_back().then(&unread).then(&behind_unread);
        self.later_edits = if new_unread.is_empty() {
            Vec::new()
        } else {
            vec![new_unread]
        };
        let text_before = self.base_text;
        self.start_from_new_text();
        let step = TextStep {
            text_before,
            text_after: self.base_text,
            edit_before: std::mem::take(&mut self.settled_edit),
            edit,
        };
        (step, behind_unread)
    }

    /// Counts a change of the text, once somebody asked for it.
    pub(super) fn text_changed(&mut self) {
        self.text_revision += u64::from(self.text_revision > 0);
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

    /// Makes an undo step of an edit made from outside, when nothing else was edited since.
    pub(super) fn step_of(&mut self, edit: TextEdit) -> TextStep {
        self.later_edits = vec![edit];
        self.take_step(1)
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
        self.forget_reading();
    }

    /// The edit that takes the edits of `steps` back or makes them again in the text as it is now.
    /// What was edited since stays. `None`, with nothing changed, when both changed the same place.
    pub(super) fn turn_steps(
        &mut self,
        steps: &[TextStep],
        direction: StepDirection,
    ) -> Option<TextEdit> {
        let before = (
            self.base_text,
            self.settled_edit.clone(),
            self.later_edits.clone(),
        );
        let mut all = TextEdit::default();
        for place in 0..steps.len() {
            let step = match direction {
                StepDirection::Undo => &steps[steps.len() - 1 - place],
                StepDirection::Redo => &steps[place],
            };
            let Some(edit) = self.turned_edit(step, direction) else {
                (self.base_text, self.settled_edit, self.later_edits) = before;
                return None;
            };
            all = all.then(&edit);
        }
        Some(all)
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
        let later = self.unread_edit();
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
