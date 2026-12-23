//! The shared Rails cases (`packages/core-protocol/fixtures/rails-import/`): the objects and the log
//! of each `schema.rb`, and what every type of the table becomes in every dialect, as the
//! TypeScript core's test (`ts-core/import/rails/rails-import-fixtures.test.ts`) wrote them.

#![cfg(feature = "import")]

use std::fs;
use std::path::Path;

use dbtablesketch_core::import::rails::read_rails_schema;
use dbtablesketch_core::model::Dialect;
use serde_json::{Map, Value, json};

fn shared_list(file_name: &str) -> Vec<Value> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/rails-import")
        .join(file_name);
    let text = fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    serde_json::from_str(&text).expect("the fixture is a JSON list")
}

fn dialect_named(name: &str) -> Dialect {
    serde_json::from_value(json!(name)).expect("a dialect")
}

fn results_of(case: &Value) -> &Map<String, Value> {
    case["results"].as_object().expect("results by dialect")
}

/// The value with every number as a float, as JavaScript has them.
fn with_float_numbers(value: Value) -> Value {
    match value {
        Value::Number(number) => json!(number.as_f64().expect("a finite number")),
        Value::Array(items) => items.into_iter().map(with_float_numbers).collect(),
        Value::Object(fields) => fields
            .into_iter()
            .map(|(key, field)| (key, with_float_numbers(field)))
            .collect(),
        other => other,
    }
}

// AC: IM-10.2
// AC: IM-10.4
#[test]
fn both_cores_import_the_same_tables() {
    let cases = shared_list("cases.json");
    assert!(cases.len() > 10, "only {} cases", cases.len());
    for case in &cases {
        let source = case["source"].as_str().expect("a source");
        for (dialect, expected) in results_of(case) {
            let parsed = read_rails_schema(source, dialect_named(dialect))
                .unwrap_or_else(|failure| panic!("{}: {}", case["name"], failure.message));
            let actual = with_float_numbers(json!({
                "dialect": parsed.dialect,
                "schemas": parsed.schema.schemas,
                "tables": parsed.schema.tables,
                "relationships": parsed.schema.relationships,
                "warnings": parsed.warnings,
                "skipped": parsed.skipped,
                "outside_foreign_keys": parsed.outside_foreign_keys,
            }));
            let expected = with_float_numbers(expected.clone());
            for (field, expected_field) in expected.as_object().expect("an import") {
                let place = format!("{} ({dialect}), {field}", case["name"]);
                assert_eq!(&actual[field], expected_field, "{place}");
            }
        }
    }
}

// AC: IM-10.3
#[test]
fn both_cores_have_the_same_table_of_types() {
    let types = shared_list("types.json");
    assert!(types.len() > 90, "only {} calls", types.len());
    for case in &types {
        let call = case["call"].as_str().expect("a call");
        assert_eq!(results_of(case).len(), 4, "{call} in every dialect");
        let source = format!("create_table \"types\", id: false do |t|\n  {call}\nend\n");
        for (dialect, expected) in results_of(case) {
            let parsed = read_rails_schema(&source, dialect_named(dialect))
                .unwrap_or_else(|failure| panic!("{call}: {}", failure.message));
            assert!(parsed.skipped.is_empty(), "{call} is read");
            let column = &parsed.schema.tables[0].columns[0];
            let messages: Vec<&str> = parsed
                .warnings
                .iter()
                .map(|warning| warning.message.as_str())
                .collect();
            let actual = with_float_numbers(json!({
                "type": column.column_type,
                "nullable": column.nullable,
                "unsigned": column.unsigned,
                "auto_increment": column.auto_increment,
                "warnings": messages,
            }));
            let expected = with_float_numbers(expected.clone());
            assert_eq!(actual, expected, "{call} ({dialect})");
        }
    }
}
