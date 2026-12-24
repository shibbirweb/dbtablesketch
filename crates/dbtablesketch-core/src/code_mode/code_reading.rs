//! What the core and the module with the DBML parser say to each other (D2 of the code-mode
//! plan). `core.wasm` has no parser (D11), so the reading runs in `dbml.wasm`, in the import
//! worker. That worker can be replaced at any time, so the core keeps everything needed to start
//! again: the text and the schema. The reader keeps only its last good reading, named by
//! `reading_id`, so an edit sends no schema and gets back only the objects that changed.

use serde::{Deserialize, Serialize};

use super::{SchemaChange, TextEdit};
use crate::dbml::WrittenObject;
use crate::model::{CodeRelationships, Dialect};
use crate::protocol::{DbmlDiagnostic, TextChange};

/// A text to read, or to change as the diagram did.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CodeReadingRequest {
    /// The name of this reading.
    pub reading_id: u64,
    /// The reading whose schema the document has now. `None` sends the schema itself.
    pub previous_reading_id: Option<u64>,
    /// What changed in the document since that reading, and in the text already (an undo).
    pub known_changes: Vec<DiagramChange>,
    /// The changes the text does not have yet; `None` only reads it.
    pub writing: Option<CodeWriting>,
    /// Whether to lay the text out in place of reading it (CM-08). The reader keeps what it read.
    pub is_formatting: bool,
    /// What to find in the text in place of reading it (CM-07). The reader keeps what it read.
    pub finding: Option<CodeFinding>,
    /// The diagram's dialect.
    pub dialect: Dialect,
    /// The diagram's name.
    pub name: String,
    /// The diagram's description.
    pub description: String,
}

impl CodeReadingRequest {
    /// The request to lay a text out.
    pub fn to_format(reading_id: u64, dialect: Dialect) -> Self {
        Self {
            is_formatting: true,
            ..Self::about_the_text(reading_id, dialect)
        }
    }

    /// The request to find something in a text.
    pub fn to_find(reading_id: u64, dialect: Dialect, finding: CodeFinding) -> Self {
        Self {
            finding: Some(finding),
            ..Self::about_the_text(reading_id, dialect)
        }
    }

    /// A request that needs nothing of the diagram.
    fn about_the_text(reading_id: u64, dialect: Dialect) -> Self {
        Self {
            reading_id,
            previous_reading_id: None,
            known_changes: Vec::new(),
            writing: None,
            is_formatting: false,
            finding: None,
            dialect,
            name: String::new(),
            description: String::new(),
        }
    }
}

/// What to find in a text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CodeFinding {
    /// The block at a place, in UTF-16 units.
    At(u32),
    /// The block of the table with this name, by its parts.
    Table(Vec<String>),
}

/// A block of a text, with its places in UTF-16 units.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FoundCode {
    /// Where it starts.
    pub from: u32,
    /// Where it ends.
    pub to: u32,
    /// Where its name starts.
    pub name_from: u32,
    /// What it is, as the text names it; `None` for neither a table nor a relationship.
    pub object: Option<WrittenObject>,
}

/// A change of what a text says of a diagram.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct DiagramChange {
    /// The database objects.
    pub schema: SchemaChange,
    /// The diagram's new name.
    pub name: Option<String>,
    /// The diagram's new description.
    pub description: Option<String>,
    /// The new place of its relationships: those the text has move there (CM-13.4).
    pub code_relationships: Option<CodeRelationships>,
}

/// Changes of the diagram that become edits of the text.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CodeWriting {
    /// The changes, oldest first: each gets an edit of its own, since each is an undo step.
    pub changes: Vec<DiagramChange>,
    /// Whether the text was never compared with its diagram (CM-03.7).
    pub is_first_look: bool,
    /// Where a new relationship goes (CM-13.2), until one of the changes chooses another place.
    pub code_relationships: CodeRelationships,
}

/// A reading for the host to have done outside the core.
#[derive(Debug, Clone, PartialEq)]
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
    /// The text follows the diagram.
    Written(Box<WrittenCode>),
    /// The text said something else than the diagram before the change.
    DoesNotMatch,
    /// The text has a mistake that hides what is where, so it stays as it is.
    CannotWrite,
    /// The changes that lay the text out.
    Formatted(Vec<TextChange>),
    /// The text has a mistake, so it is not laid out.
    HasErrors,
    /// The block that was looked for; `None` when the text has none.
    Found(Option<FoundCode>),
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

/// The edits that make a text follow its diagram.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct WrittenCode {
    /// One for each change, each an edit of the text the one before it made.
    pub edits: Vec<TextEdit>,
    /// What to tell about the text with all of them.
    pub diagnostics: Vec<DbmlDiagnostic>,
    /// How many objects were written anew because smaller edits did not say what they should.
    pub rewritten_objects: usize,
    /// Whether the whole text was written anew, so its comments are gone.
    pub is_written_again: bool,
}
