//! How the shared fixtures of the Laravel columns write a case (EX-03.2, EX-04.2), for their tests.

use std::fs;
use std::path::Path;

use dbtablesketch_core::export::laravel::column_types::{LaravelDialect, laravel_dialect_for};
use dbtablesketch_core::model::{Dialect, Enum, Table};
use serde_json::{Value, json};

/// A list of cases of a shared fixture.
pub fn fixture_list(file_name: &str, list_name: &str) -> Vec<Value> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/export-files")
        .join(file_name);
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
pub fn table_of(columns: &[Value]) -> Table {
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

/// The columns of a case.
pub fn columns_of(case: &Value) -> &[Value] {
    case["columns"].as_array().expect("columns")
}

/// The Laravel dialect of a case.
pub fn dialect_of(case: &Value) -> &'static LaravelDialect {
    let dialect: Dialect = serde_json::from_value(case["dialect"].clone()).expect("a dialect");
    laravel_dialect_for(dialect).expect("a Laravel dialect")
}

/// The named enum of a case, when it has values for one.
pub fn named_enum_of(case: &Value) -> Option<Enum> {
    let values: Vec<Value> = case
        .get("enum_values")?
        .as_array()
        .expect("enum values")
        .iter()
        .map(|name| json!({ "name": name, "comment": "" }))
        .collect();
    let named_enum = json!({
        "id": "enum", "schema_id": null, "name": "status", "values": values, "comment": "",
    });
    Some(serde_json::from_value(named_enum).expect("an enum"))
}
