//! The Laravel Blueprint drafts on the shared golden files the TypeScript core's test writes
//! (`ts-core/export/blueprint/blueprint-exporter.test.ts`): the same file, byte for byte.
#![cfg(feature = "file-exports")]

use std::fs;
use std::path::Path;

use dbtablesketch_core::export::{
    BlueprintExporter, ExportContent, ExportInput, Exporter, scoped_document,
};
use dbtablesketch_core::model::Diagram;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value, json};

const DIALECTS: [&str; 5] = ["mysql", "mariadb", "postgresql", "sqlite", "sqlserver"];

fn read_fixture<Fixture: DeserializeOwned>(relative_path: &str) -> Fixture {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures")
        .join(relative_path);
    let bytes =
        fs::read(&path).unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    serde_json::from_slice(&bytes)
        .unwrap_or_else(|error| panic!("{} is as expected: {error}", path.display()))
}

fn check_golden_file(diagram_file: &str, scope: &Value, golden_name: &str) {
    let document: Diagram = read_fixture(diagram_file);
    let golden: Value = read_fixture(&format!("export-files/blueprint-{golden_name}.json"));
    let scoped = scoped_document(&document, Some(scope)).expect("the scope is in the diagram");
    let output = BlueprintExporter
        .write(&ExportInput {
            document: &scoped,
            whole_document: &document,
            options: &Map::new(),
            exported_at: 0,
        })
        .expect("the draft is written");
    let ExportContent::Text(text) = output.content else {
        panic!("the draft is one text");
    };
    assert_eq!(json!(output.filename), golden["filename"]);
    assert_eq!(json!(output.mime), golden["mime"]);
    let golden_text = golden["content"].as_str().expect("a text");
    for (line, golden_line) in text.lines().zip(golden_text.lines()) {
        assert_eq!(line, golden_line, "{golden_name}");
    }
    assert_eq!(text, golden_text, "{golden_name}");
}

// AC: EX-04.4
#[test]
fn the_online_shop_gives_the_golden_draft_in_each_dialect() {
    for dialect in DIALECTS {
        check_golden_file(
            &format!("online-shop/{dialect}.dbts.json"),
            &json!("all"),
            &format!("online-shop-{dialect}"),
        );
    }
}

// AC: EX-04.3
// AC: EX-04.4
#[test]
fn the_hard_cases_give_the_golden_drafts() {
    for dialect in DIALECTS {
        check_golden_file(
            &format!("export-files/diagrams/laravel-hard-cases-{dialect}.dbts.json"),
            &json!("all"),
            &format!("laravel-hard-cases-{dialect}"),
        );
    }
    check_golden_file(
        "export-files/diagrams/blueprint-hard-cases-postgresql.dbts.json",
        &json!("all"),
        "hard-cases-postgresql",
    );
    check_golden_file(
        "export-files/diagrams/blueprint-hard-cases-sqlserver.dbts.json",
        &json!("all"),
        "hard-cases-sqlserver",
    );
}

// AC: EX-04.6
#[test]
fn two_tables_leave_out_the_relationships_that_leave_the_export() {
    check_golden_file(
        "online-shop/postgresql.dbts.json",
        &json!({ "ids": ["orders", "order_items"] }),
        "two-tables-postgresql",
    );
}
