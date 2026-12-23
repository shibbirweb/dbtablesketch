//! The names and columns of the Laravel Blueprint drafts (EX-04.1, EX-04.2) on the shared fixture
//! the TypeScript core's test writes (`ts-core/export/blueprint/blueprint-columns.test.ts`): the
//! same models, definitions and omissions, with a case for every type of each dialect's catalog.
#![cfg(feature = "framework-exports")]

mod laravel_column_cases;

use dbtablesketch_core::export::blueprint::{
    YamlValue, column_definition, draft_columns, draft_models, yaml_line,
};
use dbtablesketch_core::export::laravel::columns::LaravelColumnContext;
use dbtablesketch_core::model::{Dialect, Table};
use dbtablesketch_core::type_catalog::catalog_types;
use laravel_column_cases::{columns_of, dialect_of, fixture_list, named_enum_of, table_of};
use serde_json::{Value, json};

fn cases(list_name: &str) -> Vec<Value> {
    let found = fixture_list("blueprint-columns.json", list_name);
    assert!(!found.is_empty(), "there are {list_name}");
    found
}

// AC: EX-04.2
#[test]
fn definitions_are_the_typescript_ones_on_every_shared_case() {
    for case in cases("columns") {
        let table = table_of(columns_of(&case));
        let named_enum = named_enum_of(&case);
        let written = column_definition(
            &table,
            &table.columns[0],
            &LaravelColumnContext {
                laravel: dialect_of(&case),
                named_enum: named_enum.as_ref(),
                enum_type_name: case.get("enum_type_name").and_then(Value::as_str),
                checks: &[],
                key_modifiers: "",
            },
        );
        let name = &case["name"];
        assert_eq!(json!(written.definition), case["definition"], "{name}");
        assert_eq!(json!(written.omissions), case["omissions"], "{name}");
    }
}

// AC: EX-04.2
#[test]
fn every_catalog_type_of_each_dialect_has_a_definition() {
    let names: Vec<Value> = cases("columns")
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
}

// AC: EX-04.2
#[test]
fn the_keys_of_a_model_are_the_typescript_ones() {
    for case in cases("tables") {
        let laravel = dialect_of(&case);
        let has_meta = case["has_meta"].as_bool().expect("has_meta");
        let written = draft_columns(&table_of(columns_of(&case)), has_meta, laravel, |_| {
            LaravelColumnContext {
                laravel,
                named_enum: None,
                enum_type_name: None,
                checks: &[],
                key_modifiers: "",
            }
        });
        let lines: Vec<String> = written
            .entries
            .iter()
            .map(|entry| {
                let value = entry
                    .definition
                    .as_deref()
                    .map_or(YamlValue::False, YamlValue::Text);
                yaml_line(2, &entry.key, value)
            })
            .collect();
        assert_eq!(json!(lines), case["lines"], "{}", case["name"]);
        assert_eq!(
            json!(written.omissions),
            case["omissions"],
            "{}",
            case["name"]
        );
    }
}

// AC: EX-04.1
#[test]
fn models_are_named_as_in_typescript() {
    for case in cases("models") {
        let tables: Vec<Table> = case["tables"]
            .as_array()
            .expect("tables")
            .iter()
            .map(|name| Table {
                name: name.as_str().expect("a name").to_owned(),
                ..table_of(&[])
            })
            .collect();
        let models: Vec<Value> = draft_models(&tables, |_| case["schema"].as_str())
            .iter()
            .map(|model| {
                json!({
                    "name": model.name,
                    "table": model.table_name,
                    "names_table": model.names_table,
                    "refused_name": model.refused_name,
                })
            })
            .collect();
        assert_eq!(json!(models), case["models"]);
    }
}
