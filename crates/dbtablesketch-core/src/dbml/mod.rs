//! DBML (`06-data-model.md`, Mapping to other formats; `dbml/` in the TypeScript core): the
//! writer the clipboard's plain text and the DBML export share. DBML import and code mode will
//! read it here too: the lexer and the lossless syntax tree are its first layers.

#[allow(
    dead_code,
    reason = "the grammar (part 2 of the dbml-parser plan) uses it"
)]
mod lexer;
#[allow(
    dead_code,
    reason = "the grammar (part 2 of the dbml-parser plan) uses it"
)]
mod syntax_kind;
#[cfg(test)]
mod syntax_tests;
#[allow(
    dead_code,
    reason = "the grammar (part 2 of the dbml-parser plan) uses it"
)]
mod syntax_tree;
#[cfg(test)]
mod tests;
mod write_dbml;

pub use write_dbml::{dbml_name, dbml_string, write_dbml};
