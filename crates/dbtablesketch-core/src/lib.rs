//! DBTableSketch domain core.
//!
//! Pure logic with no I/O: the diagram model, validation, import, export and
//! layout live here (decision D17). It never depends on the server or on
//! browser APIs, so the same code runs in the server and as WASM.

pub mod clipboard;
pub mod code_mode;
pub mod column_type_text;
pub mod core;
pub mod dbml;
pub mod defaults;
pub mod dialect_conversion;
pub mod document_lookup;
pub mod editing;
pub mod export;
pub mod field_checks;
pub mod file_format;
pub mod geometry;
pub mod identity_columns;
pub mod ids;
pub mod import;
pub mod index_names;
pub mod jobs;
pub mod model;
pub mod mysql_reserved_words;
pub mod operations;
pub mod postgresql_names;
pub mod protocol;
pub mod rendering;
pub mod schema_names;
pub mod search;
pub mod session;
pub mod sql_format;
pub mod sqlite_reserved_words;
pub mod sqlserver_reserved_words;
pub mod timestamps;
pub mod tools;
pub mod type_catalog;
pub mod validation;
pub mod viewing;

pub use crate::core::{Core, CoreEnvironment};

/// The version of this crate, taken from the workspace version.
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

#[cfg(test)]
mod tests {
    use super::VERSION;

    #[test]
    fn version_is_semver() {
        let is_number =
            |part: &str| !part.is_empty() && part.bytes().all(|byte| byte.is_ascii_digit());
        // `1.2.3`, or `1.2.3-beta.4` for a beta.
        let (numbers, beta_number) = match VERSION.split_once("-beta.") {
            Some((numbers, beta_number)) => (numbers, Some(beta_number)),
            None => (VERSION, None),
        };
        let parts: Vec<&str> = numbers.split('.').collect();
        assert_eq!(parts.len(), 3, "version {VERSION} has three parts");
        for part in parts.into_iter().chain(beta_number) {
            assert!(
                is_number(part),
                "version part {part} of {VERSION} is a number"
            );
        }
    }
}
