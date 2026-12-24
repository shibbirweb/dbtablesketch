//! Code mode (`05-code-mode.md`; `09-core-interface.md`, Code mode): the diagram's DBML text and
//! the requests that read and edit it.
//!
//! The document holds the text (`dbml_text`) and the schema, and the schema is the only source of
//! truth. An edit changes the text at once, so nothing that happens later can lose it; then the
//! text is read, in process or in `dbml.wasm` (`code_reading`), and a text without errors changes
//! the schema as one undo step (`code_requests`). `code_session` knows how far the text was read
//! and moves the text through undo and redo.

#[cfg(feature = "dbml-import")]
mod code_reader;
mod code_reading;
mod code_requests;
mod code_session;
mod document_change;
mod new_object_places;
mod schema_change;
mod text_edit;

#[cfg(all(test, feature = "dbml-import"))]
mod tests;

#[cfg(feature = "dbml-import")]
pub use code_reader::CodeReader;
pub use code_reading::{CodeReading, CodeReadingAnswer, CodeReadingRequest, OutsideCodeReading};
pub use code_requests::CODE_REQUESTS;
pub(crate) use code_requests::{finish_code_reading, redo_code_step, undo_code_step};
pub use code_session::{CodeSession, TextStep};
pub use document_change::{CodeStep, DocumentChange, LayoutChange};
pub use schema_change::SchemaChange;
pub use text_edit::TextEdit;
