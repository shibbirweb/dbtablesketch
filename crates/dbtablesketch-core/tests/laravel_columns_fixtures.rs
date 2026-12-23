//! The columns of the Laravel migrations (EX-03.2) on the shared fixture the TypeScript core's test
//! writes (`ts-core/export/laravel/laravel-columns.test.ts`): the same statements, with a case for
//! every type of each dialect's catalog.
#![cfg(feature = "framework-exports")]

use std::fs;
use std::path::Path;

use dbtablesketch_core::export::laravel::column_types::{LaravelDialect, laravel_dialect_for};
use dbtablesketch_core::export::laravel::columns::{
    LaravelColumnContext, column_statement, is_foreign_id_column, timestamps_statement,
};
use dbtablesketch_core::model::{Dialect, Enum, Table};
use dbtablesketch_core::type_catalog::catalog_types;
use serde_json::{Value, json};

fn cases(list_name: &str) -> Vec<Value> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/export-files/laravel-columns.json");
    let bytes =
        fs::read(&path).unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    let fixture: Value = serde_json::from_slice(&bytes).expect("a fixture is JSON");
    fixture[list_name]
        .as_array()
        .expect("a list of cases")
        .clone()
}

/// The fields of `changes` over those of `base`.
fn merged(mut base: Value, changes: &Value) -> Value {
    let fields = base.as_object_mut().expect("an object");
    for (name, value) in changes.as_object().expect("an object") {
        fields.insert(name.clone(), value.clone());
    }
    base
}

/// A table with the case's columns, each written as what differs from a plain one.
fn table_of(columns: &[Value]) -> Table {
    let columns: Vec<Value> = columns
        .iter()
        .enumerate()
        .map(|(position, changes)| {
            let plain = json!({
                "name": "value", "nullable": false, "primary_key": false, "unique": false,
                "auto_increment": false, "identity": null, "unsigned": false, "default": null,
                "checks": [], "comment": "",
            });
            let mut column = merged(plain, changes);
            column["id"] = json!(format!("column_{position}"));
            if column["type"].get("enum_id").is_none() {
                column["type"] = merged(json!({ "params": [], "array_dims": 0 }), &column["type"]);
            }
            column
        })
        .collect();
    serde_json::from_value(json!({
        "id": "table", "schema_id": null, "name": "products", "alias": null, "comment": "",
        "color": null, "group_id": null, "columns": columns, "indexes": [], "checks": [],
        "records": null,
    }))
    .expect("a table")
}

fn columns_of(case: &Value) -> &[Value] {
    case["columns"].as_array().expect("columns")
}

fn dialect_of(case: &Value) -> &'static LaravelDialect {
    let dialect: Dialect = serde_json::from_value(case["dialect"].clone()).expect("a dialect");
    laravel_dialect_for(dialect).expect("a Laravel dialect")
}

// AC: EX-03.2
#[test]
fn columns_are_the_typescript_statements_on_every_shared_case() {
    let statement_cases = cases("statements");
    assert!(!statement_cases.is_empty(), "there are cases");
    for case in &statement_cases {
        let table = table_of(columns_of(case));
        let named_enum: Option<Enum> = case.get("enum_values").map(|names| {
            let values: Vec<Value> = names
                .as_array()
                .expect("enum values")
                .iter()
                .map(|name| json!({ "name": name, "comment": "" }))
                .collect();
            serde_json::from_value(json!({
                "id": "enum", "schema_id": null, "name": "status", "values": values, "comment": "",
            }))
            .expect("an enum")
        });
        let checks: Vec<String> = case.get("checks").map_or_else(Vec::new, |checks| {
            serde_json::from_value(checks.clone()).expect("check clauses")
        });
        let context = LaravelColumnContext {
            laravel: dialect_of(case),
            named_enum: named_enum.as_ref(),
            enum_type_name: case.get("enum_type_name").and_then(Value::as_str),
            checks: &checks,
            key_modifiers: "",
        };
        let written = column_statement(&table, &table.columns[0], &context);
        assert_eq!(json!(written.lines), case["lines"], "{}", case["name"]);
        assert_eq!(
            json!(written.is_primary_key),
            case["is_primary_key"],
            "{}",
            case["name"]
        );
    }
}

// AC: EX-03.2
#[test]
fn every_catalog_type_of_each_dialect_has_a_case() {
    let names: Vec<Value> = cases("statements")
        .iter()
        .map(|case| case["name"].clone())
        .collect();
    for (dialect, dialect_name) in [
        (Dialect::Mysql, "mysql"),
        (Dialect::Mariadb, "mariadb"),
        (Dialect::Postgresql, "postgresql"),
        (Dialect::Sqlite, "sqlite"),
    ] {
        for catalog_type in catalog_types(dialect) {
            let name = json!(format!("{dialect_name} {}", catalog_type.name));
            assert!(names.contains(&name), "{name} has no case");
        }
    }
    assert!(
        laravel_dialect_for(Dialect::Sqlserver).is_none(),
        "SQL Server has no type catalog yet"
    );
}

// AC: EX-03.2
#[test]
fn timestamps_and_foreign_ids_are_found_as_in_typescript() {
    for case in cases("timestamps") {
        let written = timestamps_statement(&table_of(columns_of(&case)), dialect_of(&case));
        assert_eq!(
            json!(written.as_ref().map(|written| &written.statement)),
            case["statement"],
            "{}",
            case["name"]
        );
        assert_eq!(
            json!(written.map(|written| written.first_position)),
            case["first_position"],
            "{}",
            case["name"]
        );
    }
    for case in cases("foreign_ids") {
        let table = table_of(std::slice::from_ref(&case["column"]));
        assert_eq!(
            json!(is_foreign_id_column(&table.columns[0], dialect_of(&case))),
            case["is_foreign_id"],
            "{}",
            case["name"]
        );
    }
}
