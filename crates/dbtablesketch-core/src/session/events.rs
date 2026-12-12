//! The payloads of the session's events (`09-core-interface.md`, Events): `history` and `dirty`.

use serde::Serialize;

/// The `history` event: what undo and redo would do now.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct HistoryStatus {
    /// Whether there is a step to undo.
    pub can_undo: bool,
    /// Whether there is a step to redo.
    pub can_redo: bool,
    /// The label of the step undo would revert.
    pub undo_label: Option<String>,
    /// The label of the step redo would apply again.
    pub redo_label: Option<String>,
}

impl HistoryStatus {
    /// Nothing to undo or redo, as after `new`, `open` and `close`.
    pub fn empty() -> Self {
        Self {
            can_undo: false,
            can_redo: false,
            undo_label: None,
            redo_label: None,
        }
    }
}

/// The `dirty` event: whether there are changes since the last save, and which revision was
/// saved.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct DirtyStatus {
    /// Whether the document changed since `since_revision` was saved.
    pub dirty: bool,
    /// The revision last saved.
    pub since_revision: u64,
}
