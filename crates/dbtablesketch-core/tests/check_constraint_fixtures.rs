//! The shared check fixtures (`packages/core-protocol/fixtures/check-constraints/`): the checks of
//! each dialect's script are read where they stand, with their names and texts, and its diagram
//! exports as the TypeScript core's does (`ts-core/export/check-constraints.test.ts`), whose SQL
//! CI runs on every database.

#![cfg(all(feature = "import", feature = "file-exports"))]

use std::fs;
use std::path::Path;

use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

/// A fixed clock and random bytes that count up, so every id differs.
struct CountingEnvironment {
    next_byte: u32,
}

impl CoreEnvironment for CountingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        self.next_byte += 1;
        for (byte, counted) in bytes
            .iter_mut()
            .zip(self.next_byte.to_le_bytes().into_iter().cycle())
        {
            *byte = counted;
        }
    }
}

fn fixture_bytes(file_name: &str) -> Vec<u8> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/check-constraints")
        .join(file_name);
    fs::read(&path).unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

fn call(core: &mut Core, request_type: &str, payload: &Value) -> Value {
    let mut environment = CountingEnvironment { next_byte: 0 };
    let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
    let mut messages = core.handle_message(&request, &mut environment);
    // Opening SQL is a job that answers once its slices have run.
    while core.has_pending_work() {
        messages.extend(core.run_pending_work(&mut environment));
    }
    let response = messages
        .iter()
        .find(|message| message.get("ok").is_some())
        .expect("a response");
    assert_eq!(response["ok"], json!(true), "{request_type}: {response}");
    response["result"].clone()
}

fn text_of(result: &Value) -> String {
    let bytes = Bytes::from_json(&result["bytes"]).expect("the result's bytes");
    String::from_utf8(bytes.0).expect("the bytes are UTF-8")
}

/// Every check of the diagram with its table and the column it is on, null for the table's own.
fn checks_of(diagram: &Value) -> Vec<Value> {
    let list = |value: &Value| value.as_array().expect("a list").clone();
    let mut found = Vec::new();
    for table in list(&diagram["schema"]["tables"]) {
        let mut add = |column_name: &Value, owner: &Value| {
            for check in list(&owner["checks"]) {
                found.push(json!({
                    "table": table["name"], "column": column_name,
                    "name": check["name"], "expression": check["expression"],
                }));
            }
        };
        for column in list(&table["columns"]) {
            add(&column["name"], &column);
        }
        add(&Value::Null, &table);
    }
    found
}

fn check_dialect(dialect: &str) {
    let expected: Value =
        serde_json::from_slice(&fixture_bytes(&format!("{dialect}.json"))).expect("JSON");
    let script = fixture_bytes(&format!("{dialect}.sql"));
    let mut core = Core::new("0.0.0");
    let file = json!({ "bytes": Bytes(script).into_json(), "name": "products.sql" });
    call(&mut core, "open", &file);
    let saved = call(
        &mut core,
        "serialize",
        &json!({ "format": "dbtablesketch" }),
    );
    let diagram: Value = serde_json::from_str(&text_of(&saved)).expect("the file is JSON");
    assert_eq!(diagram["dialect"], json!(dialect));
    assert_eq!(json!(checks_of(&diagram)), expected["checks"], "{dialect}");
    let options = json!({ "format": "sql", "scope": "all", "options": {} });
    let exported = call(&mut core, "export", &options);
    assert_eq!(
        json!(text_of(&exported)),
        expected["exported_sql"],
        "{dialect}"
    );
}

// AC: CO-20.4
// AC: CO-20.5
#[test]
fn the_checks_of_a_script_are_read_where_they_stand_and_written_back() {
    for dialect in ["mysql", "mariadb", "postgresql", "sqlite", "sqlserver"] {
        check_dialect(dialect);
    }
}
