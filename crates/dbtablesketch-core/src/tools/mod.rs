//! Tool requests (`09-core-interface.md`, Tools; `requests/tool-requests.ts` in the TypeScript
//! core): the type catalog, Reset all positions (the tidy auto layout), the clipboard and
//! the difference of two files.

mod auto_layout;
mod catalog_get;
mod clipboard_copy;
mod document_diff;
mod layout_auto;
#[cfg(test)]
mod tests;
pub mod tidy_layout;

use crate::core::RequestHandler;

pub use auto_layout::{ObjectPosition, auto_layout_operations, tidy_positions};
use catalog_get::catalog_get_request;
use clipboard_copy::clipboard_copy_request;
use document_diff::diff_request;
use layout_auto::layout_auto_request;
pub(crate) use layout_auto::require_snap_step;

/// The tool requests by name, in the TypeScript core's order, for the core's request registry.
pub const TOOL_REQUESTS: [(&str, RequestHandler); 4] = [
    ("catalog.get", catalog_get_request),
    ("layout.auto", layout_auto_request),
    ("clipboard.copy", clipboard_copy_request),
    ("diff", diff_request),
];
