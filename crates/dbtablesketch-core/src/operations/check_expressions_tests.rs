//! The checks of a table follow a renamed column (CO-20.6). The TypeScript core reads the same
//! cases (`packages/core-protocol/fixtures/check-constraints/expressions.json`) in
//! `operations/check-expressions.test.ts`.

use std::path::Path;

use serde::Deserialize;
use serde_json::{Value, json};

use super::check_expressions::{check_with_renamed_column, unknown_column_names};
use crate::Core;
use crate::core::tests::FixedEnvironment;
use crate::defaults::build_column;
use crate::model::{Dialect, Table};
use crate::protocol::Bytes;

#[derive(Deserialize)]
struct RenameCase {
    dialect: Dialect,
    table: String,
    expression: String,
    before: String,
    after: String,
    renamed: String,
}

#[derive(Deserialize)]
struct UnknownNamesCase {
    dialect: Dialect,
    table: String,
    columns: Vec<String>,
    expression: String,
    unknown_names: Vec<String>,
}

#[derive(Deserialize)]
struct ExpressionCases {
    renames: Vec<RenameCase>,
    unknown_names: Vec<UnknownNamesCase>,
}

fn expression_cases() -> ExpressionCases {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/check-constraints/expressions.json");
    let text = std::fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    serde_json::from_str(&text).expect("the cases are JSON")
}

// AC: CO-20.6
#[test]
fn a_renamed_column_is_renamed_where_an_expression_names_it() {
    for case in expression_cases().renames {
        let renamed = check_with_renamed_column(
            case.dialect,
            &case.table,
            &case.expression,
            &case.before,
            &case.after,
        );
        assert_eq!(
            renamed.as_ref().unwrap_or(&case.expression),
            &case.renamed,
            "{:?}: {} to {} in {}",
            case.dialect,
            case.before,
            case.after,
            case.expression
        );
    }
}

fn table_with_columns(name: &str, column_names: &[String]) -> Table {
    let columns: Vec<Value> = column_names
        .iter()
        .map(|column_name| {
            let given = json!({ "id": format!("c-{column_name}"), "name": column_name });
            let column = build_column(Some(&given), "test", &json_type()).expect("a column");
            serde_json::to_value(column).expect("a column is JSON")
        })
        .collect();
    serde_json::from_value(json!({
        "id": "t-1", "schema_id": null, "name": name, "alias": null, "comment": "",
        "color": null, "group_id": null, "columns": columns, "indexes": [], "checks": [],
        "records": null,
    }))
    .expect("a table")
}

fn json_type() -> crate::model::ColumnType {
    serde_json::from_value(json!({ "name": "int", "params": [], "array_dims": 0 })).expect("a type")
}

// AC: CO-20.6
#[test]
fn only_a_name_where_nothing_but_a_column_can_stand_is_unknown() {
    for case in expression_cases().unknown_names {
        let table = table_with_columns(&case.table, &case.columns);
        assert_eq!(
            unknown_column_names(case.dialect, &table, &case.expression),
            case.unknown_names,
            "{:?}: {}",
            case.dialect,
            case.expression
        );
    }
}

struct ShopSession {
    core: Core,
    environment: FixedEnvironment,
    next_request_id: u64,
}

impl ShopSession {
    /// `products` with a check on `price`, and one of its own that names `price` and `code`;
    /// `orders` with a `price` of its own.
    fn open() -> Self {
        let mut session = Self {
            core: Core::new("9.9.9"),
            environment: FixedEnvironment::new(),
            next_request_id: 1,
        };
        session.call("new", &json!({ "name": "Shop", "dialect": "postgresql" }));
        let check = |id: &str, expression: &str| json!({ "id": id, "name": null, "expression": expression });
        session.apply(&json!([
            { "op": "table.add", "table": {
                "id": "t-products", "name": "products",
                "columns": [{ "id": "c-price", "name": "price" }, { "id": "c-code", "name": "code" }],
            } },
            { "op": "table.add", "table": {
                "id": "t-orders", "name": "orders",
                "columns": [{ "id": "c-order-price", "name": "price" }],
            } },
            { "op": "check.add", "parent_id": "c-price", "check": check("k-price", "price > 0") },
            { "op": "check.add", "parent_id": "t-products",
                "check": check("k-products", "code <> 'price' OR price > 1") },
            { "op": "check.add", "parent_id": "t-orders", "check": check("k-orders", "price > 2") },
        ]));
        session
    }

    fn call(&mut self, request_type: &str, payload: &Value) -> Value {
        let request = json!({
            "v": 1, "id": self.next_request_id, "type": request_type, "payload": payload,
        });
        self.next_request_id += 1;
        let messages = self.core.handle_message(&request, &mut self.environment);
        let response = messages.last().expect("a response");
        assert_eq!(response["ok"], json!(true), "{request_type}: {response}");
        response["result"].clone()
    }

    fn apply(&mut self, operations: &Value) {
        self.call(
            "apply",
            &json!({ "label": "Edit", "merge_key": null, "ops": operations }),
        );
    }

    /// The expressions of every check, the columns' first in each table.
    fn expressions(&mut self) -> Vec<String> {
        let saved = self.call("serialize", &json!({ "format": "dbtablesketch" }));
        let bytes = Bytes::from_json(&saved["bytes"]).expect("the file's bytes");
        let diagram: Value = serde_json::from_slice(&bytes.0).expect("the file is JSON");
        let list = |value: &Value| value.as_array().expect("a list").clone();
        list(&diagram["schema"]["tables"])
            .iter()
            .flat_map(|table| {
                let mut owners = list(&table["columns"]);
                owners.push(table.clone());
                owners
            })
            .flat_map(|owner| list(&owner["checks"]))
            .map(|check| check["expression"].as_str().expect("a text").to_string())
            .collect()
    }

    fn unknown_column_issues(&mut self) -> Vec<Value> {
        let issues = self.call("validate", &json!({}));
        let warnings = issues["warnings"].as_array().expect("the warnings");
        warnings
            .iter()
            .filter(|issue| issue["code"] == json!("check_unknown_column"))
            .cloned()
            .collect()
    }
}

// AC: CO-20.6
#[test]
fn a_rename_changes_the_checks_of_its_table_in_one_undo_step() {
    let mut session = ShopSession::open();
    let before = session.expressions();
    session.apply(&json!([
        { "op": "column.update", "id": "c-price", "set": { "name": "Unit price" } },
    ]));
    let after = [
        r#""Unit price" > 0"#,
        r#"code <> 'price' OR "Unit price" > 1"#,
        "price > 2",
    ];
    assert_eq!(session.expressions(), after);
    session.call("undo", &json!({}));
    assert_eq!(session.expressions(), before);
    session.call("redo", &json!({}));
    assert_eq!(session.expressions(), after);
}

// AC: CO-20.6
#[test]
fn a_name_another_column_has_too_is_kept() {
    let mut session = ShopSession::open();
    session.apply(&json!([
        { "op": "column.update", "id": "c-code", "set": { "name": "price" } },
        { "op": "column.update", "id": "c-code", "set": { "name": "label" } },
    ]));
    assert_eq!(
        session.expressions(),
        ["price > 0", "price <> 'price' OR price > 1", "price > 2"]
    );
}

// AC: CO-20.6
#[test]
fn deleting_a_column_deletes_its_checks_and_lists_the_tables_that_names_it() {
    let mut session = ShopSession::open();
    assert_eq!(session.unknown_column_issues(), Vec::<Value>::new());
    session.apply(&json!([{ "op": "column.delete", "id": "c-price" }]));
    assert_eq!(
        session.expressions(),
        ["code <> 'price' OR price > 1", "price > 2"]
    );
    assert_eq!(
        session.unknown_column_issues(),
        [json!({
            "code": "check_unknown_column",
            "message": "A check of table products names price, which is no column of the table",
            "object_ids": ["t-products", "k-products"],
        })]
    );
    session.call("undo", &json!({}));
    assert_eq!(session.unknown_column_issues(), Vec::<Value>::new());
}
