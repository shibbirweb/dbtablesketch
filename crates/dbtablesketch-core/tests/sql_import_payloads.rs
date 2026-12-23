//! The shared import payloads (`packages/core-protocol/fixtures/sql-import/`): the Rust SQL
//! importer must read each of the 25 SQL fixtures into exactly what the TypeScript importer
//! gives back (dialect, payload with its ids, warnings, skipped statements and
//! foreign keys to tables outside the input), whose test
//! (`ts-core/import/sql/import-payloads-fixture.test.ts`) writes and checks the same files
//! (CR-03.5, CR-03.6).

#![cfg(feature = "import")]

use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::CoreEnvironment;
use dbtablesketch_core::import::{
    ImportInput, ImportStep, Importer, ParsedImport, SqlImporter, text_of,
};
use dbtablesketch_core::jobs::WorkSlice;
use serde_json::{Map, Value, json};

/// A clock that never moves, so one slice reads the whole input.
struct StoppedClock;

impl CoreEnvironment for StoppedClock {
    fn now_milliseconds(&mut self) -> u64 {
        0
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

fn repository_folder(relative_path: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join(relative_path)
}

fn fixture_paths() -> Vec<String> {
    let path =
        repository_folder("packages/core-protocol/fixtures/sql-statements/statement-lines.json");
    let text = fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    let statement_lines: Map<String, Value> =
        serde_json::from_str(&text).expect("the statement lines are a JSON object");
    statement_lines.keys().cloned().collect()
}

fn import_sql(text: String) -> ParsedImport {
    let mut parse = SqlImporter
        .start(ImportInput {
            text,
            bytes: Vec::new(),
            dialect: None,
            diagram_dialect: None,
            failed_statements: Vec::new(),
        })
        .expect("this build reads the format");
    let mut environment = StoppedClock;
    loop {
        let mut slice = WorkSlice::new(&mut environment);
        match parse.advance(&mut slice) {
            Ok(ImportStep::Finished(parsed)) => return *parsed,
            Ok(ImportStep::Working { .. }) => {}
            Err(failure) => panic!("the import fails: {failure:?}"),
        }
    }
}

/// The import as the fixture files hold it, with every number as a float, as JavaScript has
/// them.
fn import_value(parsed: &ParsedImport) -> Value {
    let payload: Value =
        serde_json::from_str(&parsed.clipboard_text(&parsed.layout)).expect("the payload is JSON");
    with_float_numbers(json!({
        "dialect": parsed.dialect,
        "payload": payload,
        "warnings": parsed.warnings,
        "skipped": parsed.skipped,
        "outside_foreign_keys": parsed.outside_foreign_keys,
    }))
}

fn with_float_numbers(value: Value) -> Value {
    match value {
        Value::Number(number) => json!(number.as_f64().expect("a finite number")),
        Value::Array(items) => Value::Array(items.into_iter().map(with_float_numbers).collect()),
        Value::Object(fields) => Value::Object(
            fields
                .into_iter()
                .map(|(key, field)| (key, with_float_numbers(field)))
                .collect(),
        ),
        other => other,
    }
}

/// Where two values first differ, as a path with both values.
fn first_difference(path: &str, actual: &Value, expected: &Value) -> Option<String> {
    match (actual, expected) {
        (Value::Object(actual_fields), Value::Object(expected_fields)) => {
            for (key, expected_field) in expected_fields {
                let field_path = format!("{path}.{key}");
                match actual_fields.get(key) {
                    Some(actual_field) => {
                        if let Some(difference) =
                            first_difference(&field_path, actual_field, expected_field)
                        {
                            return Some(difference);
                        }
                    }
                    None => return Some(format!("{field_path} is missing")),
                }
            }
            actual_fields
                .keys()
                .find(|key| !expected_fields.contains_key(*key))
                .map(|key| format!("{path}.{key} is not expected"))
        }
        (Value::Array(actual_items), Value::Array(expected_items)) => {
            for (index, (actual_item, expected_item)) in
                actual_items.iter().zip(expected_items).enumerate()
            {
                if let Some(difference) =
                    first_difference(&format!("{path}[{index}]"), actual_item, expected_item)
                {
                    return Some(difference);
                }
            }
            (actual_items.len() != expected_items.len()).then(|| {
                format!(
                    "{path} has {} items here and {} in TypeScript; the first extra is {}",
                    actual_items.len(),
                    expected_items.len(),
                    actual_items
                        .get(expected_items.len())
                        .or_else(|| expected_items.get(actual_items.len()))
                        .map(Value::to_string)
                        .unwrap_or_default()
                )
            })
        }
        _ => (actual != expected)
            .then(|| format!("{path} is {actual} here and {expected} in TypeScript")),
    }
}

// AC: CR-03.5
// AC: CR-03.6
// AC: DB-11.3 (the fixture `mariadb-dump/library.sql`)
// AC: DB-10.6 (the fixture `sqlite-schema/library.sql`)
// AC: DB-15.4 (the fixtures `sqlserver-scripts/`)
// AC: IM-08.3 (the fixtures `dump-commands/`)
// AC: DB-15.5 (the fixture `sqlserver-scripts/azure-sql.sql`)
#[test]
fn every_sql_fixture_imports_into_the_typescript_payload() {
    let fixture_paths = fixture_paths();
    assert_eq!(fixture_paths.len(), 25, "the 25 SQL fixtures");
    let fixture_folder = repository_folder("apps/web/src/lib/core/ts-core/import/sql/fixtures");
    let payload_folder = repository_folder("packages/core-protocol/fixtures/sql-import");
    let mut differences = Vec::new();
    for fixture_path in &fixture_paths {
        let bytes = fs::read(fixture_folder.join(fixture_path))
            .unwrap_or_else(|error| panic!("{fixture_path} can be read: {error}"));
        let payload_path = payload_folder.join(format!("{}.json", fixture_path.replace('/', "-")));
        let expected_text = fs::read_to_string(&payload_path)
            .unwrap_or_else(|error| panic!("{} can be read: {error}", payload_path.display()));
        let expected =
            with_float_numbers(serde_json::from_str(&expected_text).expect("a payload file"));
        let actual = import_value(&import_sql(text_of(&bytes)));
        if let Some(difference) = first_difference("", &actual, &expected) {
            differences.push(format!("{fixture_path}: {difference}"));
        }
    }
    assert!(differences.is_empty(), "{}", differences.join("\n"));
}
