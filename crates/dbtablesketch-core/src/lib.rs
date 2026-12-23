//! DBTableSketch domain core.
//!
//! Pure logic with no I/O: the diagram model, validation, import, export and
//! layout live here (decision D17). It never depends on the server or on
//! browser APIs, so the same code runs in the server and as WASM.

pub mod clipboard;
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
pub mod ids;
pub mod import;
pub mod index_names;
pub mod jobs;
pub mod model;
pub mod operations;
pub mod postgresql_names;
pub mod protocol;
pub mod rendering;
pub mod search;
pub mod session;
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
        let parts: Vec<&str> = VERSION.split('.').collect();
        assert_eq!(parts.len(), 3, "version {VERSION} has three parts");
        for part in parts {
            assert!(
                part.chars().all(|character| character.is_ascii_digit()),
                "version part {part} is a number"
            );
        }
    }
}
