//! DBML (`06-data-model.md`, Mapping to other formats; `dbml/` in the TypeScript core): the
//! writer the clipboard's plain text and the DBML export share. DBML import and code mode will
//! read it here too: the lexer, the lossless syntax tree, the grammar, the mapping to the model
//! and the errors in plain words.

mod dbml_text;
mod diagnostics;
#[cfg(test)]
mod diagnostics_tests;
mod lexer;
#[cfg(test)]
mod literal_tests;
mod literals;
mod mapping;
#[cfg(test)]
mod mapping_link_tests;
#[cfg(test)]
mod mapping_tests;
mod parser;
#[cfg(test)]
mod parser_tests;
#[cfg(test)]
mod round_trip_tests;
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
pub use write_dbml::write_dbml;
