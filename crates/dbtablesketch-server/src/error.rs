//! The one error type handlers answer with, and how it becomes an HTTP response (SV-01.11).
//!
//! Every API error answers `{"error":{"code":...,"message":...}}`. The codes are a closed list the
//! API promises to keep: `not_found` (404) and `internal` (500). Later features add theirs here.

use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde_json::json;

/// The message an unexpected failure answers with; its cause goes to the log only.
pub const INTERNAL_ERROR_MESSAGE: &str = "Something went wrong on the server.";

/// An error a handler answers with, each variant with a stable code and status.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    /// No such endpoint or resource: 404, code `not_found`.
    #[error("not found: {message}")]
    NotFound {
        /// What was not found, for the person reading the answer.
        message: String,
    },
    /// An unexpected failure: 500, code `internal`. The cause is logged and never sent.
    #[error("internal error: {0}")]
    Internal(Box<dyn std::error::Error + Send + Sync>),
}

impl AppError {
    /// An unexpected failure with its cause, which only the log will hold.
    pub fn internal(cause: impl Into<Box<dyn std::error::Error + Send + Sync>>) -> Self {
        Self::Internal(cause.into())
    }

    /// The stable code the API answers with.
    pub fn code(&self) -> &'static str {
        match self {
            Self::NotFound { .. } => "not_found",
            Self::Internal(_) => "internal",
        }
    }

    /// The HTTP status the API answers with.
    pub fn status(&self) -> StatusCode {
        match self {
            Self::NotFound { .. } => StatusCode::NOT_FOUND,
            Self::Internal(_) => StatusCode::INTERNAL_SERVER_ERROR,
        }
    }

    /// The message the API answers with: never the cause of an unexpected failure.
    fn public_message(&self) -> &str {
        match self {
            Self::NotFound { message } => message,
            Self::Internal(_) => INTERNAL_ERROR_MESSAGE,
        }
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        if let Self::Internal(cause) = &self {
            tracing::error!(cause = %cause, "unexpected failure");
        }
        let body = json!({
            "error": {
                "code": self.code(),
                "message": self.public_message(),
            }
        });
        (self.status(), Json(body)).into_response()
    }
}
