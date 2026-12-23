//! The columns of the Laravel migrations (EX-03.2) on the shared fixture the TypeScript core's test
//! writes (`ts-core/export/laravel/laravel-columns.test.ts`): the same statements, with a case for
//! every type of each dialect's catalog.
#![cfg(feature = "framework-exports")]

use dbtablesketch_core::export::laravel::column_types::laravel_dialect_for;
use dbtablesketch_core::export::laravel::columns::{
    LaravelColumnContext, column_statement, is_foreign_id_column, timestamps_statement,
};
use dbtablesketch_core::model::Dialect;
use dbtablesketch_core::type_catalog::catalog_types;
use serde_json::{Value, json};

mod laravel_column_cases;

use laravel_column_cases::{columns_of, dialect_of, fixture_list, named_enum_of, table_of};

fn cases(list_name: &str) -> Vec<Value> {
    fixture_list("laravel-columns.json", list_name)
}

// AC: EX-03.2
#[test]
fn columns_are_the_typescript_statements_on_every_shared_case() {
    let statement_cases = cases("statements");
    assert!(!statement_cases.is_empty(), "there are cases");
    for case in &statement_cases {
        let table = table_of(columns_of(case));
        let named_enum = named_enum_of(case);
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
