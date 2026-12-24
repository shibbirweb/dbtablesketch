//! Writes the file format's schema for `src/file_format/schema_validation.rs` to compile in: the
//! published one without its indentation and descriptions, which hold no rule and would only make
//! the WebAssembly modules larger. A test there checks that both mean the same.

use std::path::Path;
use std::{env, fs};

use serde_json::Value;

const PUBLISHED_SCHEMA: &str = "../../packages/file-format/schema/dbtablesketch.schema.json";

/// Leaves out every `description` text. A property or definition that is named `description`
/// holds a schema, not a text, and stays.
fn leave_out_descriptions(schema: &mut Value) {
    match schema {
        Value::Object(fields) => {
            fields.retain(|name, value| !(name == "description" && value.is_string()));
            fields.values_mut().for_each(leave_out_descriptions);
        }
        Value::Array(items) => items.iter_mut().for_each(leave_out_descriptions),
        _ => {}
    }
}

fn main() {
    println!("cargo::rerun-if-changed=build.rs");
    println!("cargo::rerun-if-changed={PUBLISHED_SCHEMA}");
    let published = fs::read_to_string(PUBLISHED_SCHEMA).expect("the published schema is readable");
    let mut schema: Value =
        serde_json::from_str(&published).expect("the published schema is valid JSON");
    leave_out_descriptions(&mut schema);
    let output_folder = env::var_os("OUT_DIR").expect("cargo sets OUT_DIR for build scripts");
    fs::write(
        Path::new(&output_folder).join("dbtablesketch.schema.json"),
        schema.to_string(),
    )
    .expect("the build's output folder is writable");
}
