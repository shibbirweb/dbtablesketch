//! Tool requests (`09-core-interface.md`, Tools; `requests/tool-requests.ts` in the TypeScript
//! core): the clipboard so far; the type catalog and auto layout join here.

mod clipboard_copy;
#[cfg(test)]
mod tests;

use crate::core::RequestHandler;

use clipboard_copy::clipboard_copy_request;

/// The tool requests by name, for the core's request registry.
pub const TOOL_REQUESTS: [(&str, RequestHandler); 1] = [("clipboard.copy", clipboard_copy_request)];
