//! One wasm-bindgen function, built three ways to measure what `dbml-rs` adds to a module:
//! without `dbml-rs` (the baseline: wasm-bindgen and the string passing only), with its grammar
//! (`--features dbml-grammar`), with its grammar and checker (`--features dbml-checked`), and
//! with a lossless token layer and tree from `logos` and `rowan` instead of `dbml-rs`
//! (`--features lossless-libraries`, in `lossless_tokens.rs`).
//! `../scripts/measure-wasm-size.ts` builds, measures and times all four.

#[cfg(feature = "lossless-libraries")]
mod lossless_tokens;

use wasm_bindgen::prelude::wasm_bindgen;

/// The table count of the DBML source, or the parse error as text.
#[wasm_bindgen]
pub fn summarize_dbml(source: &str) -> String {
    summarize(source)
}

#[cfg(feature = "dbml-checked")]
fn summarize(source: &str) -> String {
    match dbml_rs::parse_dbml(source) {
        Ok(analyzed) => format!("tables {}", analyzed.tables().len()),
        Err(error) => format!("error {error}"),
    }
}

#[cfg(all(feature = "dbml-grammar", not(feature = "dbml-checked")))]
fn summarize(source: &str) -> String {
    match dbml_rs::parse_dbml_unchecked(source) {
        Ok(schema) => format!("tables {}", schema.tables().len()),
        Err(error) => format!("error {error}"),
    }
}

#[cfg(all(
    feature = "lossless-libraries",
    not(any(feature = "dbml-grammar", feature = "dbml-checked"))
))]
fn summarize(source: &str) -> String {
    lossless_tokens::summarize_tokens(source)
}

#[cfg(not(any(
    feature = "dbml-grammar",
    feature = "dbml-checked",
    feature = "lossless-libraries"
)))]
fn summarize(source: &str) -> String {
    format!("bytes {}", source.len())
}
