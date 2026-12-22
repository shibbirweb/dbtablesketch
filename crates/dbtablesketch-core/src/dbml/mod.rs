//! DBML (`06-data-model.md`, Mapping to other formats; `dbml/` in the TypeScript core): the
//! writer the clipboard's plain text and the DBML export share. DBML import and code mode will
//! read it here too: the lexer, the lossless syntax tree and the grammar are its first layers.

mod lexer;
mod parser;
#[cfg(test)]
mod parser_tests;
mod syntax_kind;
#[cfg(test)]
mod syntax_tests;
mod syntax_tree;
#[cfg(test)]
mod tests;
mod write_dbml;

pub use write_dbml::{dbml_name, dbml_string, write_dbml};
