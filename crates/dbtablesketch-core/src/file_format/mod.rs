//! Reads and writes diagram files (`docs/plans/06-data-model.md`, File format), as
//! `packages/file-format` does: the same checks, problem codes and messages when reading (older
//! files upgraded, newer ones opened read-only), and the same bytes when writing.

use std::fmt;

use serde::Serialize;

mod file_name;
mod read;
mod schema_validation;
mod string_formats;
mod upgrade;
mod upgrade_steps;
mod write;

pub use file_name::diagram_file_name;
pub use read::{
    ReadDocument, read_document, read_document_with_upgrade_steps, read_written_document,
};
#[cfg(feature = "import")]
pub(crate) use upgrade::format_version_of;
pub use upgrade::{MissingUpgradeStep, UpgradeStep, upgrade_document, upgrade_step_problems};
pub use upgrade_steps::{
    DEFAULT_AUTOSAVE_SECONDS, FromVersion1To2, FromVersion2To3, FromVersion3To4, FromVersion4To5,
    FromVersion5To6, FromVersion6To7, FromVersion7To8, SHIPPED_UPGRADE_STEPS,
};
pub use write::{javascript_number_text, write_compact_json, write_document};

/// The value of `format` in every diagram file.
pub const FORMAT_NAME: &str = "dbtablesketch";

/// The `format_version` this crate reads and writes.
pub const CURRENT_FORMAT_VERSION: u32 = 8;

/// The extension of saved files; any extension opens, files are recognised by `format`.
pub const FILE_EXTENSION: &str = ".dbts.json";

/// The media type of saved files.
pub const FILE_MIME_TYPE: &str = "application/json";

/// Why a file could not be read, with the codes of the TypeScript reader
/// (`packages/file-format/src/read.ts`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum FileProblemCode {
    /// The file is not UTF-8 text or not valid JSON.
    NotJson,
    /// The file is JSON but not a diagram file.
    NotADiagram,
    /// `format_version` is missing or not a whole number of 0 or more.
    InvalidVersion,
    /// No upgrade step leads from the file's version to the current one.
    MissingUpgrade,
    /// The document does not follow the file format.
    InvalidDocument,
    /// A newer version's file whose known parts changed shape, so it cannot be shown.
    UnreadableNewerVersion,
}

/// A file that could not be read: a code, one sentence for the person opening it, and where the
/// problems are.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct FileProblem {
    /// What kind of problem it is.
    pub code: FileProblemCode,
    /// One sentence for the person opening the file.
    pub message: String,
    /// Where the problems are, such as `/schema/tables/0/name: must be string`.
    pub details: Vec<String>,
}

impl FileProblem {
    fn new(code: FileProblemCode, message: impl Into<String>, details: Vec<String>) -> Self {
        Self {
            code,
            message: message.into(),
            details,
        }
    }
}

impl fmt::Display for FileProblem {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.message)?;
        for detail in &self.details {
            write!(formatter, "\n{detail}")?;
        }
        Ok(())
    }
}

impl std::error::Error for FileProblem {}
