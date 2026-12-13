//! The payloads of the events the core pushes outside a session change (`09-core-interface.md`,
//! Events and Code mode): `progress`, `log`, and the code mode events `dbml.edits` and
//! `dbml.diagnostics` (Phase 2: their types are fixed now, nothing sends them yet). The session's
//! own events (`changed`, `history`, `dirty`) are in `session/events.rs`, `issues` is an
//! `IssueList`.

use serde::{Deserialize, Serialize};

/// The `progress` event of a running job, such as reading an import.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct ProgressEvent<'job> {
    /// The job's id, as the request that started it answered.
    pub job_id: &'job str,
    /// What the job does, for people.
    pub label: &'job str,
    /// The steps done so far.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub done: u64,
    /// The steps in all.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub total: u64,
}

/// How much a `log` message matters.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum LogLevel {
    /// Details for debugging.
    Debug,
    /// Something worth knowing.
    Info,
    /// Something probably wrong.
    Warn,
    /// Something that failed.
    Error,
}

/// The `log` event: a message from the core for the developer console.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct LogEvent {
    /// How much it matters.
    pub level: LogLevel,
    /// The message.
    pub message: String,
}

/// One edit to the DBML text: the characters from `from` to `to` replaced by `insert`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct TextChange {
    /// The first character replaced.
    pub from: u32,
    /// The character after the last one replaced.
    pub to: u32,
    /// The new text.
    pub insert: String,
}

/// The `dbml.edits` event: the canvas changed the document, so the DBML text changes too.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct DbmlEditsEvent {
    /// The edits, in order.
    pub changes: Vec<TextChange>,
    /// The document revision the text now matches.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub revision: u64,
}

/// One error in the DBML text, from character `from` to `to`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct DbmlDiagnostic {
    /// The first character of the error.
    pub from: u32,
    /// The character after the error.
    pub to: u32,
    /// The error, for people.
    pub message: String,
}

/// The `dbml.diagnostics` event: the errors in the DBML text, an empty list when it reads.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct DbmlDiagnosticsEvent {
    /// The errors, in text order.
    pub errors: Vec<DbmlDiagnostic>,
}
