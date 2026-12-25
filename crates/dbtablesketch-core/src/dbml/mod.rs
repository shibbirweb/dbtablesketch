//! DBML (`06-data-model.md`, Mapping to other formats; `dbml/` in the TypeScript core): the
//! writer the clipboard's plain text and the DBML export share, and the reader that DBML import and
//! code mode will call: `parse` gives a lossless syntax tree, `map_to_schema` the model of it,
//! `diagnose` the errors in plain words, and `keep_known_objects` the ids the diagram had.

mod dbml_text;
mod diagnostics;
#[cfg(test)]
mod diagnostics_tests;
mod edits;
mod format_dbml;
#[cfg(test)]
mod format_dbml_tests;
mod lexer;
#[cfg(test)]
mod literal_tests;
mod literals;
mod mapping;
#[cfg(test)]
mod mapping_link_tests;
#[cfg(test)]
mod mapping_tests;
mod matching;
#[cfg(test)]
mod matching_tests;
mod parser;
#[cfg(test)]
mod parser_tests;
mod places;
mod reread;
#[cfg(test)]
mod reread_tests;
#[cfg(test)]
pub(crate) mod round_trip_tests;
mod syntax_kind;
#[cfg(test)]
mod syntax_tests;
mod syntax_tree;
mod syntax_view;
#[cfg(test)]
mod tests;
mod type_text;
mod write_dbml;

pub use dbml_text::{dbml_name, dbml_string};
pub use diagnostics::{
    Diagnostic, LogEntry, ReadingLog, Severity, SyntaxError, diagnose, first_syntax_error,
    line_and_column, named_dialect, reading_log,
};
#[cfg(all(test, feature = "dbml-import"))]
pub(crate) use edits::every_operation_tests::{Operations, whole_text};
pub use edits::{
    FollowedText, ReadText, TextReplacement, differing_ids, follow_schema, move_relationships,
};
pub use format_dbml::format_dbml;
pub use mapping::{MappedText, OutsideRelationship, ProjectDetails, map_to_schema};
pub use matching::keep_known_objects;
pub use parser::{ParsedText, parse};
pub use places::{
    WrittenEnd, WrittenObject, WrittenPlace, id_of_written, place_at, place_of_table,
    table_name_parts,
};
pub use reread::{KnownText, Reread};
pub use write_dbml::{settle_key_columns, write_dbml, write_dbml_as};
