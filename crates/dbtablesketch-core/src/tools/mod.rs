//! Tool requests (`09-core-interface.md`, Tools; `requests/tool-requests.ts` in the TypeScript
//! core): the type catalog and the clipboard so far; auto layout joins here.

mod catalog_get;
mod clipboard_copy;
#[cfg(test)]
mod tests;

use crate::core::RequestHandler;

use catalog_get::catalog_get_request;
use clipboard_copy::clipboard_copy_request;

/// The tool requests by name, in the TypeScript core's order, for the core's request registry.
pub const TOOL_REQUESTS: [(&str, RequestHandler); 2] = [
    ("catalog.get", catalog_get_request),
    ("clipboard.copy", clipboard_copy_request),
];
