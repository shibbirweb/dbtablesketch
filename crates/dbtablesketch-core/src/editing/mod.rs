//! Editing (`09-core-interface.md`, Editing and History): `apply` runs a batch of operations as
//! one undo step, `undo` and `redo` step through the history. The operations themselves live in
//! `crate::operations`.

mod apply;
mod change_recorder;
mod history;
mod link_ids;
mod link_layout;
mod link_patch;

pub use apply::{
    AppliedStep, BatchResult, EDITING_REQUESTS, apply_as_one_step, apply_as_one_step_with_paste,
    run_operations, run_operations_with_paste,
};
pub use change_recorder::{ChangeRecorder, UndoStep, undo_all};
pub use history::{History, HistoryEntry};

#[cfg(test)]
mod link_patch_tests;
#[cfg(test)]
mod tests;
