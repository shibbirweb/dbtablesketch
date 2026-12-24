//! The shared cases of `sql.format` (`packages/core-protocol/fixtures/sql-format/`): each option
//! value and each dialect gives exactly `<case>.sql` (TL-01.2, TL-01.3). The built module is held
//! to the same files by `crates/dbtablesketch-wasm/tests/sql-format.test.ts`.
//!
//! `WRITE_SQL_FORMAT_FIXTURES=1 cargo test -p dbtablesketch-core --test sql_format_fixtures`
//! writes the expected files again; read what changed before committing.

#![cfg(feature = "import")]

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::sql_format::{SqlToFormat, format_sql};
use serde_json::{Map, Value, json};

fn fixture_path(file_name: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/sql-format")
        .join(file_name)
}

fn fixture_text(file_name: &str) -> String {
    let path = fixture_path(file_name);
    fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

fn cases() -> Vec<Value> {
    serde_json::from_str(&fixture_text("cases.json")).expect("the cases are JSON")
}

fn formatted(case: &Value, text: &str) -> String {
    let payload = Map::from_iter([
        ("text".to_string(), json!(text)),
        ("dialect".to_string(), case["dialect"].clone()),
        ("options".to_string(), case["options"].clone()),
    ]);
    let request = SqlToFormat::read(&payload).expect("a case is a request");
    format_sql(&request).expect("a case formats")
}

fn check_cases(criterion: &str) {
    let is_writing = std::env::var_os("WRITE_SQL_FORMAT_FIXTURES").is_some();
    let cases = cases();
    let of_criterion = cases
        .iter()
        .filter(|case| case["criterion"] == json!(criterion));
    for case in of_criterion {
        let name = case["name"].as_str().expect("a case has a name");
        let input = fixture_text(case["input"].as_str().expect("an input file"));
        let output = formatted(case, &input);
        if is_writing {
            fs::write(fixture_path(&format!("{name}.sql")), &output)
                .expect("a fixture can be written");
            continue;
        }
        assert_eq!(output, fixture_text(&format!("{name}.sql")), "{name}");
        assert_eq!(formatted(case, &output), output, "{name}, formatted again");
    }
}

// AC: TL-01.2
#[test]
fn every_value_of_every_option_gives_its_output_byte_for_byte() {
    check_cases("TL-01.2");
}

// AC: TL-01.3
#[test]
fn every_dialects_own_syntax_gives_its_output_byte_for_byte() {
    check_cases("TL-01.3");
}

#[test]
fn every_file_belongs_to_a_case() {
    let mut expected = BTreeSet::from(["README.md".to_string(), "cases.json".to_string()]);
    for case in cases() {
        expected.insert(format!("{}.sql", case["name"].as_str().expect("a name")));
        expected.insert(case["input"].as_str().expect("an input").to_string());
    }
    let files: BTreeSet<String> = fs::read_dir(fixture_path(""))
        .expect("the fixtures can be listed")
        .map(|entry| {
            let entry = entry.expect("a fixture entry");
            entry.file_name().to_string_lossy().into_owned()
        })
        .collect();
    assert_eq!(files, expected);
}
