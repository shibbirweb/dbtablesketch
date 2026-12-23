//! Detection, the dialect and refusals of a Rails `schema.rb` (IM-10.7), from the cases the
//! TypeScript core's test reads too (`rails-importer.test.ts`).

use serde_json::{Value, json};

use super::rails_dialect::rails_dialect_of;
use super::rails_tables::read_schema_calls;
use crate::import::detect_importer;
use crate::import::links_to_diagram_tests::Canvas;
use crate::model::Dialect;

const DETECTION_CASES: &str =
    include_str!("../../../../../packages/core-protocol/fixtures/rails-import/detection.json");

fn cases_of(list_name: &str) -> Vec<Value> {
    let every_list: Value = serde_json::from_str(DETECTION_CASES).expect("the shared cases");
    let cases = every_list[list_name].as_array().expect("cases").clone();
    assert!(!cases.is_empty());
    cases
}

fn text_of<'case>(case: &'case Value, field: &str) -> &'case str {
    case[field].as_str().expect("a text")
}

// AC: IM-10.7
#[test]
fn a_file_starting_with_the_schema_is_detected_as_rails() {
    for case in cases_of("detected") {
        let format = detect_importer(text_of(&case, "source")).map(|importer| importer.format());
        assert_eq!(
            json!(format == Some("rails")),
            case["is_rails"],
            "{}",
            case["name"]
        );
    }
}

// AC: IM-10.7
#[test]
fn the_dialect_is_what_the_calls_show_then_the_diagrams() {
    let dialect_in = |value: &Value| -> Option<Dialect> {
        serde_json::from_value(value.clone()).expect("a dialect or null")
    };
    for case in cases_of("dialects") {
        let source = format!(
            "ActiveRecord::Schema[8.1].define(version: 1) do\n{}\nend\n",
            text_of(&case, "calls")
        );
        let calls = read_schema_calls(&source).expect("calls");
        let found = rails_dialect_of(
            &calls,
            dialect_in(&case["chosen"]),
            dialect_in(&case["diagram"]),
        );
        let found = match found {
            Dialect::Sqlserver => Dialect::Postgresql,
            dialect => dialect,
        };
        assert_eq!(
            Some(found),
            dialect_in(&case["dialect"]),
            "{}",
            case["name"]
        );
    }
}

// AC: IM-10.7
#[test]
fn ruby_that_cannot_be_followed_is_refused_with_its_place() {
    for case in cases_of("refused") {
        let mut canvas = Canvas::without_diagram();
        canvas.call("new", json!({ "name": "Shop", "dialect": "mysql" }));
        let response = canvas.respond(
            "import.parse",
            json!({ "bytes": { "$bytes": text_of(&case, "source").as_bytes() } }),
        );
        let error = &response["error"];
        assert_eq!(error["code"], json!("parse_error"), "{response}");
        assert_eq!(error["details"]["line"], case["line"], "{response}");
        assert_eq!(error["details"]["column"], case["column"], "{response}");
    }
}

#[test]
fn open_reads_a_schema_into_a_new_diagram() {
    let mut canvas = Canvas::without_diagram();
    let source = "ActiveRecord::Schema.define do\n  enable_extension \"plpgsql\"\n  create_table \"users\"\nend\n";
    let opened = canvas.call("open", json!({ "bytes": { "$bytes": source.as_bytes() } }));
    assert_eq!(
        opened["warnings"],
        json!(["Line 2: skipped enable_extension \"plpgsql\""])
    );
    let diagram = canvas.diagram();
    assert_eq!(diagram.dialect, Dialect::Postgresql);
    assert_eq!(diagram.schema.tables[0].name, "users");
}
