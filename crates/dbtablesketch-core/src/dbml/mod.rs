//! DBML (`06-data-model.md`, Mapping to other formats; `dbml/` in the TypeScript core): the
//! writer the clipboard's plain text and the DBML export share. DBML import and code mode will
//! read it here too.

#[cfg(test)]
mod tests;
mod write_dbml;

pub use write_dbml::{dbml_name, dbml_string, write_dbml};
