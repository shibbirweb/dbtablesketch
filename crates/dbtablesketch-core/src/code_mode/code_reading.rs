//! What the core and the module with the DBML parser say to each other (D2 of the code-mode
//! plan). `core.wasm` has no parser (D11), so the reading runs in `dbml.wasm`, in the import
//! worker. That worker can be replaced at any time, so the core keeps everything needed to start
//! again: the text and the schema. The reader keeps only its last good reading, named by
//! `reading_id`, so an edit sends no schema and gets back only the objects that changed.

use serde::{Deserialize, Serialize};

use super::SchemaChange;
use crate::model::Dialect;
use crate::protocol::DbmlDiagnostic;

/// A text to read.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CodeReadingRequest {
    /// The name of this reading.
    pub reading_id: u64,
    /// The reading whose schema the document has now. `None` sends the schema itself.
    pub previous_reading_id: Option<u64>,
    /// The diagram's dialect.
    pub dialect: Dialect,
    /// The diagram's name.
    pub name: String,
    /// The diagram's description.
    pub description: String,
}

/// A reading for the host to have done outside the core.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OutsideCodeReading {
    /// The request.
    pub request: CodeReadingRequest,
    /// The whole text.
    pub text: String,
    /// The document's schema as compact JSON, when the request names no previous reading.
    pub schema_json: Option<String>,
}

/// What the reader answers.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CodeReadingAnswer {
    /// The reader does not have the previous reading (its worker is new): send the schema.
    NeedsSchema,
    /// The text was read.
    Read(Box<CodeReading>),
}

/// What a text says, next to what the document had.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CodeReading {
    /// What to tell about the text, in text order.
    pub diagnostics: Vec<DbmlDiagnostic>,
    /// What changed; empty when the text has errors.
    pub change: SchemaChange,
    /// The diagram's new name, when the text's `Project` has another one.
    pub name: Option<String>,
    /// The diagram's new description, when the `Note` of the text's `Project` changed.
    pub description: Option<String>,
}
