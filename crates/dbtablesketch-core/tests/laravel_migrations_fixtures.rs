//! The Laravel migrations on the shared golden files the TypeScript core's test writes
//! (`ts-core/export/laravel/laravel-exporter.test.ts`): the same files, byte for byte.
#![cfg(feature = "framework-exports")]

use std::fs;
use std::path::Path;

use dbtablesketch_core::export::{
    ExportContent, ExportInput, ExportedFile, Exporter, LaravelExporter, scoped_document,
};
use dbtablesketch_core::model::{Diagram, Dialect};
use serde::de::DeserializeOwned;
use serde_json::{Map, Value, json};

/// 2026-12-23 23:59:58 UTC, as in the TypeScript test.
const EXPORTED_AT: u64 = 1_798_070_398_000;

const DIALECTS: [&str; 4] = ["mysql", "mariadb", "postgresql", "sqlite"];

fn read_fixture<Fixture: DeserializeOwned>(relative_path: &str) -> Fixture {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures")
        .join(relative_path);
    let bytes =
        fs::read(&path).unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    serde_json::from_slice(&bytes)
        .unwrap_or_else(|error| panic!("{} is as expected: {error}", path.display()))
}

fn migrations_of(document: &Diagram, scope: &Value) -> Vec<ExportedFile> {
    let scoped = scoped_document(document, Some(scope)).expect("the scope is in the diagram");
    let output = LaravelExporter
        .write(&ExportInput {
            document: &scoped,
            whole_document: document,
            options: &Map::new(),
            exported_at: EXPORTED_AT,
        })
        .expect("the migrations are written");
    assert_eq!(
        output.filename,
        format!("{}-laravel-migrations.zip", document.name)
    );
    assert_eq!(output.mime, "application/zip");
    match output.content {
        ExportContent::Files(files) => files,
        ExportContent::Text(_) => panic!("the migrations are several files"),
    }
}

/// Compares file by file, so a difference shows the one file it is in.
fn check_golden_files(document: &Diagram, scope: &Value, golden_file: &str) {
    let golden: Vec<Value> = read_fixture(&format!("export-files/{golden_file}"));
    let files = migrations_of(document, scope);
    for (file, expected) in files.iter().zip(&golden) {
        assert_eq!(json!(file.path), expected["path"], "{golden_file}");
        assert_eq!(
            file.text,
            expected["text"].as_str().expect("a text"),
            "{golden_file}: {}",
            file.path
        );
    }
    assert_eq!(files.len(), golden.len(), "{golden_file}");
}

// AC: EX-03.1
// AC: EX-03.4
#[test]
fn the_online_shop_gives_the_golden_files_in_each_dialect() {
    for dialect in DIALECTS {
        let document: Diagram = read_fixture(&format!("online-shop/{dialect}.dbts.json"));
        let golden_file = format!("laravel-online-shop-{dialect}.json");
        check_golden_files(&document, &json!("all"), &golden_file);
    }
}

// AC: EX-03.3
// AC: EX-03.4
#[test]
fn the_hard_cases_give_the_golden_files_in_each_dialect() {
    for dialect in DIALECTS {
        let document: Diagram = read_fixture(&format!(
            "export-files/diagrams/laravel-hard-cases-{dialect}.dbts.json"
        ));
        let golden_file = format!("laravel-hard-cases-{dialect}.json");
        check_golden_files(&document, &json!("all"), &golden_file);
    }
}

// AC: EX-03.6
#[test]
fn two_tables_name_the_foreign_keys_that_leave_the_export() {
    let document: Diagram = read_fixture("online-shop/mysql.dbts.json");
    let scope = json!({ "ids": ["orders", "order_items"] });
    check_golden_files(&document, &scope, "laravel-two-tables-mysql.json");
}

// AC: EX-03.1
#[test]
fn a_dialect_without_laravel_columns_is_refused() {
    let mut document: Diagram = read_fixture("online-shop/mysql.dbts.json");
    document.dialect = Dialect::Sqlserver;
    let failure = LaravelExporter
        .write(&ExportInput {
            document: &document,
            whole_document: &document,
            options: &Map::new(),
            exported_at: EXPORTED_AT,
        })
        .expect_err("SQL Server has no type catalog yet");
    let failure = format!("{failure:?}");
    assert!(failure.contains("not sqlserver"), "{failure}");
}
