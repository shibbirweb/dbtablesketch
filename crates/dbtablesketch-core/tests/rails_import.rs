//! The shared Rails cases (`packages/core-protocol/fixtures/rails-import/`): the objects and the log
//! of each `schema.rb`, and what every type of the table becomes in every dialect, as the
//! TypeScript core's test (`ts-core/import/rails/rails-import-fixtures.test.ts`) wrote them.

#![cfg(feature = "import")]

use std::fs;
use std::path::Path;

use dbtablesketch_core::import::rails::read_rails_schema;
use dbtablesketch_core::model::{Dialect, IndexKind};
use serde_json::{Map, Value, json};

fn shared_text(file_name: &str) -> String {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/rails-import")
        .join(file_name);
    fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

fn shared_list(file_name: &str) -> Vec<Value> {
    serde_json::from_str(&shared_text(file_name)).expect("the fixture is a JSON list")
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
// AC: IM-10.5
// AC: IM-10.6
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
                "enums": parsed.schema.enums,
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

// AC: IM-10.1
#[test]
fn mastodons_schema_gives_the_tables_relationships_and_indexes_of_its_lines() {
    let source = shared_text("mastodon/schema.rb");
    let lines_starting = |start: &str| {
        let lines = source.lines();
        lines.filter(|line| line.starts_with(start)).count()
    };
    let parsed = read_rails_schema(&source, Dialect::Postgresql).expect("Mastodon's schema");
    let tables = &parsed.schema.tables;
    assert_eq!(tables.len(), lines_starting("  create_table "));
    assert_eq!(tables.len(), 123);
    let relationships = parsed.schema.relationships.len();
    assert_eq!(relationships, lines_starting("  add_foreign_key "));
    assert_eq!(relationships, 166);
    // A composite primary key is an index of its own kind, which is no `t.index` line.
    let indexes = tables.iter().flat_map(|table| &table.indexes);
    let (keys, indexes): (Vec<_>, Vec<_>) =
        indexes.partition(|index| index.kind == IndexKind::Primary);
    assert_eq!(keys.len(), 3);
    assert_eq!(indexes.len(), lines_starting("    t.index "));
    assert_eq!(indexes.len(), 230);
    assert_eq!(parsed.outside_foreign_keys, []);
}

// AC: IM-10.6
#[test]
fn mastodons_log_lists_what_is_left_out() {
    let source = shared_text("mastodon/schema.rb");
    let parsed = read_rails_schema(&source, Dialect::Postgresql).expect("Mastodon's schema");
    let lines_with = |text: &str| source.lines().filter(|line| line.contains(text)).count();
    let warnings_with = |text: &str| {
        let warnings = parsed.warnings.iter();
        warnings
            .filter(|warning| warning.message.contains(text))
            .count()
    };
    assert_eq!(warnings_with("rows where"), lines_with(" where: \""));
    assert_eq!(
        warnings_with("opclass is not kept"),
        lines_with(" opclass: ")
    );
    assert_eq!(warnings_with("NULLS LAST"), 1);
    assert_eq!(
        parsed.warnings.len(),
        lines_with(" where: \"") + lines_with(" opclass: ") + 1
    );
    let skipped: Vec<(Option<u64>, &str)> = parsed
        .skipped
        .iter()
        .map(|skipped| (skipped.line, skipped.statement.as_str()))
        .collect();
    assert_eq!(
        skipped,
        [
            (Some(15), "enable_extension \"pg_catalog.plpgsql\""),
            (Some(1742), "create_view \"instances\""),
            (Some(1764), "add_index \"instances\""),
            (Some(1765), "add_index \"instances\""),
            (Some(1767), "create_view \"user_ips\""),
        ]
    );
}
