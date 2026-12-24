//! The payloads of the events the core pushes outside a session change (`09-core-interface.md`,
//! Events and Code mode): `progress`, `log`, and the code mode events `dbml.edits`,
//! `dbml.diagnostics` and `dbml.rewritten`. The session's own events (`changed`, `history`, `dirty`) are in `session/events.rs`, `issues` is an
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

/// One edit to the DBML text: the characters from `from` to `to` replaced by `insert`. Places are
/// UTF-16 units of the text before all edits of the list, as an editor's change set has them.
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

/// The `dbml.edits` event: the document changed outside the editor (an undo, for example), and the
/// DBML text changed with it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct DbmlEditsEvent {
    /// The edits, in text order.
    pub changes: Vec<TextChange>,
    /// The revision of the text after them; it was one less before.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub text_revision: u64,
}

/// How much a diagnostic of the DBML text matters.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(rename_all = "snake_case")]
pub enum DbmlSeverity {
    /// The diagram cannot hold what the text says, so it stays as it was.
    Error,
    /// The text is fine, but the diagram shows something else or nothing for it.
    Notice,
}

/// One thing to tell about the DBML text, from character `from` to `to`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
#[serde(deny_unknown_fields)]
pub struct DbmlDiagnostic {
    /// The first character it is about, in UTF-16 units of the text.
    pub from: u32,
    /// The character after the last one.
    pub to: u32,
    /// Whether it is an error.
    pub severity: DbmlSeverity,
    /// The sentence for people.
    pub message: String,
}

/// The `dbml.diagnostics` event: what to tell about the DBML text once it was read, an empty list
/// when it is fine.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct DbmlDiagnosticsEvent {
    /// The errors and notices, in text order.
    pub diagnostics: Vec<DbmlDiagnostic>,
    /// The revision of the text they are about.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub text_revision: u64,
}

/// The `dbml.rewritten` event: the kept DBML text did not say what the diagram has, so it was
/// written again from the diagram (CM-03.7).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "typescript", derive(ts_rs::TS), ts(export))]
pub struct DbmlRewrittenEvent {
    /// The warning, for people.
    pub message: String,
    /// The revision of the new text.
    #[cfg_attr(feature = "typescript", ts(type = "number"))]
    pub text_revision: u64,
}
