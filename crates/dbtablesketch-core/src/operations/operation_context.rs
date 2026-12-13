//! What every operation gets (`operation-context.ts` in the TypeScript core): the document, the
//! recorder it changes the document through and the tracker it reports touched ids to (for the
//! `changed` event).

use std::collections::HashSet;

use crate::clipboard::ClipboardPayload;
use crate::dialect_conversion::DialectChangeReport;
use crate::editing::ChangeRecorder;
use crate::model::{Diagram, Id};

/// The ids a batch touched, in the order they were first touched, whether the schema changed (a
/// layout change alone does not) and what the batch's last `dialect.change` did.
#[derive(Debug, Default)]
pub struct ChangeTracker {
    touched: Vec<Id>,
    seen: HashSet<Id>,
    schema_changed: bool,
    dialect_change: Option<DialectChangeReport>,
}

impl ChangeTracker {
    /// Nothing touched yet.
    pub fn new() -> Self {
        Self::default()
    }

    /// Adds ids to the touched ones; an id already there keeps its place.
    pub fn touch<'id>(&mut self, ids: impl IntoIterator<Item = &'id str>) {
        for id in ids {
            if !self.seen.contains(id) {
                self.seen.insert(id.to_string());
                self.touched.push(id.to_string());
            }
        }
    }

    /// Marks the batch as a schema change.
    pub fn mark_schema_changed(&mut self) {
        self.schema_changed = true;
    }

    /// The touched ids, each once, in the order they were first touched.
    pub fn touched(&self) -> &[Id] {
        &self.touched
    }

    /// Whether the batch changed the schema.
    pub fn is_schema_changed(&self) -> bool {
        self.schema_changed
    }

    /// Keeps what a `dialect.change` did, for `apply`'s result; a later one in the batch wins.
    pub fn set_dialect_change(&mut self, report: DialectChangeReport) {
        self.dialect_change = Some(report);
    }

    /// What the batch's last `dialect.change` did, if it had one.
    pub fn dialect_change(&self) -> Option<&DialectChangeReport> {
        self.dialect_change.as_ref()
    }
}

/// What an operation works with while it runs.
pub struct OperationContext<'run> {
    /// The open document. Read it freely; change it only through `recorder`.
    pub document: &'run mut Diagram,
    /// Records every change, so the batch can be rolled back and undone.
    pub recorder: &'run mut ChangeRecorder,
    /// Collects the touched ids for the `changed` event.
    pub change: &'run mut ChangeTracker,
    /// Ids for objects the core creates itself (pasted copies). A redo gets the same ids again,
    /// so later history entries that name those objects still find them.
    pub new_id: &'run mut dyn FnMut() -> Id,
    /// A paste payload the caller has already read (`import.apply`'s parsed import), which the
    /// batch's `objects.paste` uses in place of reading its `json` text. None for every other
    /// batch, a redo included: the recorded operation's text gives the same paste.
    pub prepared_paste: Option<&'run ClipboardPayload>,
}
