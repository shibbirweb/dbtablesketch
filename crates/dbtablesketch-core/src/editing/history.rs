//! The undo and redo stacks (`09-core-interface.md`, History; `history.ts` in the TypeScript
//! core). One entry per `apply` batch, or per run of batches with the same `merge_key`. Undo runs
//! the recorded undo steps; redo replays the operations, which records fresh undo steps for the
//! next undo.

use std::collections::HashSet;

use serde_json::Value;

use super::change_recorder::UndoStep;
use crate::code_mode::{DocumentChange, StepText, TextStep};
use crate::model::Id;
use crate::session::HistoryStatus;

/// One undo step as the user sees it: a batch, or batches merged by their `merge_key`.
#[derive(Debug)]
pub struct HistoryEntry {
    /// The label the Edit menu shows ("Undo Add column").
    pub label: String,
    /// Consecutive batches with the same key merge into one entry.
    pub merge_key: Option<String>,
    /// The operations, as they were sent, for redo.
    pub operations: Vec<Value>,
    /// How to take the entry back, oldest first.
    pub undo_steps: Vec<UndoStep>,
    /// Ids the core made while applying the entry (pasted copies), handed back on redo.
    pub created_ids: Vec<Id>,
    /// The ids the entry changed, for the `changed` event of its undo and redo.
    pub touched: Vec<Id>,
    /// Whether the entry changed the schema, not only the layout.
    pub schema_changed: bool,
    /// The next turn of an edit of the DBML text, which has no operations and no undo steps.
    pub code_change: Option<DocumentChange>,
    /// What the entry changed in the DBML text, oldest first.
    pub texts: Vec<StepText>,
}

/// The most undo steps kept; the oldest goes first.
const LARGEST_UNDO_DEPTH: usize = 500;

/// The undo and redo stacks.
#[derive(Debug, Default)]
pub struct History {
    undo_entries: Vec<HistoryEntry>,
    redo_entries: Vec<HistoryEntry>,
}

impl History {
    /// Empty stacks.
    pub fn new() -> Self {
        Self::default()
    }

    /// Adds an applied batch; it merges into the last entry when both carry the same merge key.
    pub fn record(&mut self, entry: HistoryEntry) {
        self.redo_entries.clear();
        if let Some(last) = self.undo_entries.last_mut()
            && entry.merge_key.is_some()
            && last.merge_key == entry.merge_key
        {
            last.operations.extend(entry.operations);
            last.undo_steps.extend(entry.undo_steps);
            last.created_ids.extend(entry.created_ids);
            last.texts.extend(entry.texts);
            let mut seen: HashSet<Id> = last.touched.iter().cloned().collect();
            for id in entry.touched {
                if seen.insert(id.clone()) {
                    last.touched.push(id);
                }
            }
            last.schema_changed |= entry.schema_changed;
            return;
        }
        self.undo_entries.push(entry);
        if self.undo_entries.len() > LARGEST_UNDO_DEPTH {
            self.undo_entries.remove(0);
        }
    }

    /// Takes the entry to undo off the undo stack; the caller runs its undo steps, then hands it
    /// to `undone`.
    pub fn take_next_undo(&mut self) -> Option<HistoryEntry> {
        self.undo_entries.pop()
    }

    /// The undone entry goes on the redo stack. Its undo steps are spent: redo records new ones.
    pub fn undone(&mut self, mut entry: HistoryEntry) {
        entry.undo_steps = Vec::new();
        self.redo_entries.push(entry);
    }

    /// The entry redo would apply again.
    pub fn next_redo(&self) -> Option<&HistoryEntry> {
        self.redo_entries.last()
    }

    /// Takes the entry to redo off the redo stack when it is a step of code mode; the caller makes
    /// it again, then hands it to `redone_code_change`.
    pub fn take_next_code_redo(&mut self) -> Option<HistoryEntry> {
        self.redo_entries
            .pop_if(|entry| entry.code_change.is_some())
    }

    /// The step of code mode that was made again.
    pub fn redone_code_change(&mut self, entry: HistoryEntry) {
        self.undo_entries.push(entry);
    }

    /// The redo replayed the operations; its fresh undo steps replace the old ones.
    pub fn redone(&mut self, undo_steps: Vec<UndoStep>) {
        if let Some(mut entry) = self.redo_entries.pop() {
            // A redone entry never merges with the next batch: the user stepped through history.
            entry.undo_steps = undo_steps;
            entry.merge_key = None;
            self.undo_entries.push(entry);
        }
    }

    /// The last applied batch changes the DBML text too; its edit comes later under `number`.
    pub(crate) fn add_text(&mut self, number: u64) {
        if let Some(last) = self.undo_entries.last_mut() {
            last.texts.push(StepText { number, step: None });
        }
    }

    /// Gives the change `number` its edit of the DBML text, wherever its entry is by now.
    pub(crate) fn set_text(&mut self, number: u64, step: &TextStep) {
        let entries = self.undo_entries.iter_mut().chain(&mut self.redo_entries);
        let mut texts = entries.rev().flat_map(|entry| &mut entry.texts);
        if let Some(text) = texts.find(|text| text.number == number) {
            text.step = Some(step.clone());
        }
    }

    /// Forgets every step, as a new session does.
    pub fn clear(&mut self) {
        self.undo_entries.clear();
        self.redo_entries.clear();
    }

    /// What undo and redo would do now, for the `history` event.
    pub fn status(&self) -> HistoryStatus {
        let next_undo = self.undo_entries.last();
        let next_redo = self.redo_entries.last();
        HistoryStatus {
            can_undo: next_undo.is_some(),
            can_redo: next_redo.is_some(),
            undo_label: next_undo.map(|entry| entry.label.clone()),
            redo_label: next_redo.map(|entry| entry.label.clone()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(label: &str, merge_key: Option<&str>, touched: &[&str]) -> HistoryEntry {
        HistoryEntry {
            label: label.to_string(),
            merge_key: merge_key.map(str::to_string),
            operations: vec![Value::Null],
            undo_steps: Vec::new(),
            created_ids: Vec::new(),
            touched: touched.iter().map(|id| id.to_string()).collect(),
            schema_changed: false,
            code_change: None,
            texts: Vec::new(),
        }
    }

    #[test]
    fn batches_with_the_same_merge_key_merge_and_keep_touched_ids_once() {
        let mut history = History::new();
        history.record(entry("Nudge", Some("nudge"), &["t-1"]));
        history.record(entry("Nudge again", Some("nudge"), &["t-1", "t-2"]));
        let merged = history.take_next_undo().expect("one entry");
        assert_eq!(merged.label, "Nudge");
        assert_eq!(merged.operations.len(), 2);
        assert_eq!(merged.touched, ["t-1", "t-2"]);
        assert!(history.take_next_undo().is_none());
    }

    #[test]
    fn batches_without_a_merge_key_never_merge() {
        let mut history = History::new();
        history.record(entry("First", None, &[]));
        history.record(entry("Second", None, &[]));
        assert_eq!(history.status().undo_label.as_deref(), Some("Second"));
        history.take_next_undo();
        assert_eq!(history.status().undo_label.as_deref(), Some("First"));
    }

    #[test]
    fn a_redone_entry_does_not_merge_with_the_next_batch() {
        let mut history = History::new();
        history.record(entry("Nudge", Some("nudge"), &[]));
        let undone = history.take_next_undo().expect("an entry");
        history.undone(undone);
        history.redone(Vec::new());
        history.record(entry("Nudge", Some("nudge"), &[]));
        history.take_next_undo();
        assert!(history.status().can_undo, "the redone entry stayed apart");
    }

    #[test]
    fn keeps_at_most_the_largest_undo_depth() {
        let mut history = History::new();
        for step in 0..=LARGEST_UNDO_DEPTH {
            history.record(entry(&format!("Step {step}"), None, &[]));
        }
        let mut count = 0;
        let mut oldest = String::new();
        while let Some(entry) = history.take_next_undo() {
            count += 1;
            oldest = entry.label;
        }
        assert_eq!(count, LARGEST_UNDO_DEPTH);
        assert_eq!(oldest, "Step 1");
    }
}
