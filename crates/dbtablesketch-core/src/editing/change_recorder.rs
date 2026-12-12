//! Records how to take back every change an operation makes to the document, so a batch can be
//! rolled back when one of its operations fails (a batch is atomic) and undone later as one step
//! (`09-core-interface.md`, Editing and History; `change-recorder.ts` in the TypeScript core).
//! Operations change the document only through it.
//!
//! Each change keeps the value it replaced and a locator: a function that finds the changed
//! place again (a table by its position, a layout map). Undo steps run newest first, so when a
//! step runs the document is exactly as it was just after that change, and the positions a
//! locator holds still point at the same objects.

use std::collections::BTreeMap;
use std::fmt;

use crate::model::{Diagram, Id};

/// One change taken back: it restores what the change replaced.
pub struct UndoStep(Box<dyn FnOnce(&mut Diagram)>);

impl UndoStep {
    fn run(self, document: &mut Diagram) {
        (self.0)(document);
    }
}

impl fmt::Debug for UndoStep {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("UndoStep")
    }
}

/// The undo steps of the changes made so far, oldest first.
#[derive(Debug, Default)]
pub struct ChangeRecorder {
    undo_steps: Vec<UndoStep>,
}

impl ChangeRecorder {
    /// A recorder with nothing recorded.
    pub fn new() -> Self {
        Self::default()
    }

    /// Puts `value` in the place `locate` finds, remembering the value it replaced.
    pub fn replace<Value: 'static>(
        &mut self,
        document: &mut Diagram,
        locate: impl Fn(&mut Diagram) -> &mut Value + 'static,
        value: Value,
    ) {
        let previous = std::mem::replace(locate(document), value);
        self.push(move |document| {
            *locate(document) = previous;
        });
    }

    /// Inserts `item` into the list `locate` finds, at `position`.
    pub fn insert_at<Item: 'static>(
        &mut self,
        document: &mut Diagram,
        locate: impl Fn(&mut Diagram) -> &mut Vec<Item> + 'static,
        position: usize,
        item: Item,
    ) {
        locate(document).insert(position, item);
        self.push(move |document| {
            locate(document).remove(position);
        });
    }

    /// Removes the item at `position` from the list `locate` finds, remembering it.
    pub fn remove_at<Item: 'static>(
        &mut self,
        document: &mut Diagram,
        locate: impl Fn(&mut Diagram) -> &mut Vec<Item> + 'static,
        position: usize,
    ) {
        let removed = locate(document).remove(position);
        self.push(move |document| {
            locate(document).insert(position, removed);
        });
    }

    /// Sets a map entry, remembering its old value or that there was none.
    pub fn set_entry<Entry: 'static>(
        &mut self,
        document: &mut Diagram,
        locate: impl Fn(&mut Diagram) -> &mut BTreeMap<Id, Entry> + 'static,
        key: Id,
        value: Entry,
    ) {
        let previous = locate(document).insert(key.clone(), value);
        self.push(move |document| {
            let map = locate(document);
            match previous {
                Some(previous) => {
                    map.insert(key, previous);
                }
                None => {
                    map.remove(&key);
                }
            }
        });
    }

    /// Removes a map entry, remembering its value; nothing happens when there is none.
    pub fn remove_entry<Entry: 'static>(
        &mut self,
        document: &mut Diagram,
        locate: impl Fn(&mut Diagram) -> &mut BTreeMap<Id, Entry> + 'static,
        key: &str,
    ) {
        let Some(previous) = locate(document).remove(key) else {
            return;
        };
        let key = key.to_string();
        self.push(move |document| {
            locate(document).insert(key, previous);
        });
    }

    /// Takes back everything recorded so far, newest first.
    pub fn roll_back(&mut self, document: &mut Diagram) {
        undo_all(std::mem::take(&mut self.undo_steps), document);
    }

    /// The recorded steps, oldest first, for the history entry.
    pub fn into_steps(self) -> Vec<UndoStep> {
        self.undo_steps
    }

    fn push(&mut self, undo: impl FnOnce(&mut Diagram) + 'static) {
        self.undo_steps.push(UndoStep(Box::new(undo)));
    }
}

/// Runs undo steps newest first.
pub fn undo_all(undo_steps: Vec<UndoStep>, document: &mut Diagram) {
    for step in undo_steps.into_iter().rev() {
        step.run(document);
    }
}
