//! Code mode (`05-code-mode.md`; `09-core-interface.md`, Code mode): the diagram's DBML text and
//! the requests that read and edit it.
//!
//! The document holds the text (`dbml_text`) and the schema, and the schema is the only source of
//! truth. An edit changes the text at once, so nothing that happens later can lose it; then the
//! text is read, in process or in `dbml.wasm` (`code_reading`), and a text without errors changes
//! the schema as one undo step (`code_requests`). A change of the diagram from anywhere else waits
//! in a queue until the same reader has made it edits of the text (`text_sync`). `code_session`
//! knows how far the text was read and moves it through undo and redo. `code_formatting` lays the
//! text out for the editor and `code_finding` finds a block of it; both change nothing.
//! `syntax_comment` is what stands on top of a text that was never edited.

mod code_finding;
mod code_formatting;
#[cfg(feature = "dbml-import")]
mod code_reader;
mod code_reading;
mod code_requests;
mod code_session;
mod document_change;
mod new_object_places;
mod schema_change;
mod syntax_comment;
mod text_edit;
mod text_sync;

#[cfg(all(test, feature = "dbml-import"))]
mod finding_tests;
#[cfg(all(test, feature = "dbml-import"))]
mod following_tests;
#[cfg(all(test, feature = "dbml-import"))]
mod import_tests;
#[cfg(all(test, feature = "dbml-import"))]
mod relationship_choice_tests;
#[cfg(all(test, feature = "dbml-import"))]
mod syntax_comment_tests;
#[cfg(all(test, feature = "dbml-import"))]
mod tests;

#[cfg(feature = "dbml-import")]
pub use code_reader::CodeReader;
pub use code_reading::{
    CodeFinding, CodeReading, CodeReadingAnswer, CodeReadingRequest, CodeWriting, DiagramChange,
    FoundCode, OutsideCodeReading, WrittenCode,
};
pub use code_requests::CODE_REQUESTS;
pub(crate) use code_requests::finish_code_reading;
pub(crate) use code_session::StepDirection;
pub use code_session::{CodeSession, StepText, TextStep};
pub use document_change::{DocumentChange, LayoutChange};
pub use schema_change::SchemaChange;
pub use text_edit::TextEdit;
pub(crate) use text_sync::ChangeSource;
