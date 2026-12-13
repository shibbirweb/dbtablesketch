//! Protocol errors (`09-core-interface.md`, Message envelope): a code, a message for people and
//! details for the UI, as `core-failure.ts` in the TypeScript core.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

/// The ten error codes (`errorCodes` in `envelope.ts`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    /// A malformed request, an unknown request type or another protocol version.
    InvalidRequest,
    /// An operation that is malformed or breaks a rule.
    InvalidOp,
    /// An object the request names does not exist.
    NotFound,
    /// The request clashes with the document's state.
    Conflict,
    /// Bytes that could not be read.
    ParseError,
    /// A known request, operation or format this core does not support, or a read-only document.
    Unsupported,
    /// The input is over a size limit.
    TooLarge,
    /// A job was cancelled.
    Cancelled,
    /// The request needs an open document and none is open.
    NoDocument,
    /// A failure in the core itself.
    Internal,
}

/// A request that fails on purpose. Handlers return it; the dispatcher writes it as the failed
/// response's `error` (`ProtocolError` in `envelope.ts`). It reads back from JSON too, for a
/// failure that crosses the import boundary from `import.wasm`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct CoreFailure {
    /// The protocol error code.
    pub code: ErrorCode,
    /// One sentence for people.
    pub message: String,
    /// Details for the UI, left out of the response when `None`.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "typescript", ts(optional, type = "Record<string, unknown>"))]
    pub details: Option<Map<String, Value>>,
}

impl CoreFailure {
    /// A failure without details.
    pub fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            details: None,
        }
    }

    /// A failure with details for the UI.
    pub fn with_details(
        code: ErrorCode,
        message: impl Into<String>,
        details: Map<String, Value>,
    ) -> Self {
        Self {
            code,
            message: message.into(),
            details: Some(details),
        }
    }
}
