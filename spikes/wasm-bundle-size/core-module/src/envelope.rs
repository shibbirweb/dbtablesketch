//! The message envelope, ported from `packages/core-protocol/src/envelope.ts`
//! (09-core-interface.md, Message envelope).

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const PROTOCOL_VERSION: u32 = 1;

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    InvalidRequest,
    InvalidOp,
    NotFound,
    Conflict,
    ParseError,
    Unsupported,
    TooLarge,
    Cancelled,
    NoDocument,
    Internal,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProtocolError {
    pub code: ErrorCode,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<Value>,
}

impl ProtocolError {
    pub fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        ProtocolError {
            code,
            message: message.into(),
            details: None,
        }
    }
}

/// UI to core. `id` is chosen by the client and echoed in the response.
#[derive(Debug, Deserialize)]
pub struct RequestMessage {
    pub v: u32,
    pub id: f64,
    #[serde(rename = "type")]
    pub request_type: String,
    #[serde(default)]
    pub payload: Value,
}

/// Core to UI, answering request `id`. `revision` is the document revision after the request.
#[derive(Debug, Serialize)]
#[serde(untagged)]
pub enum ResponseMessage {
    Answered {
        v: u32,
        id: f64,
        ok: bool,
        revision: u64,
        result: Value,
    },
    Failed {
        v: u32,
        id: f64,
        ok: bool,
        error: ProtocolError,
    },
}

impl ResponseMessage {
    pub fn answered(id: f64, revision: u64, result: Value) -> Self {
        ResponseMessage::Answered {
            v: PROTOCOL_VERSION,
            id,
            ok: true,
            revision,
            result,
        }
    }

    pub fn failed(id: f64, error: ProtocolError) -> Self {
        ResponseMessage::Failed {
            v: PROTOCOL_VERSION,
            id,
            ok: false,
            error,
        }
    }
}
