//! The shared fixtures of exports with several files
//! (`packages/core-protocol/fixtures/export-files/`), written by the TypeScript core's tests
//! (`ts-core/export/zip-file.test.ts` and `table-order.test.ts`): the Rust core must write the same
//! zip bytes and put the tables in the same order (EX-03.1).

#![cfg(feature = "file-exports")]

use std::fs;
use std::path::Path;
use std::time::{Duration, Instant};

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use dbtablesketch_core::export::ExportedFile;
use dbtablesketch_core::export::table_order::tables_by_dependency;
use dbtablesketch_core::export::zip_file::zip_of;
use dbtablesketch_core::model::Diagram;
use serde_json::{Value, json};

fn read_json(relative_path: &str) -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages")
        .join(relative_path);
    let bytes =
        fs::read(&path).unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    serde_json::from_slice(&bytes).expect("a fixture is JSON")
}

fn cases(file_name: &str) -> Vec<Value> {
    let fixture = read_json(&format!("core-protocol/fixtures/export-files/{file_name}"));
    fixture.as_array().expect("a list of cases").clone()
}

fn text_of(value: &Value) -> String {
    value.as_str().expect("a text").to_owned()
}

// AC: EX-03.1
#[test]
fn zips_have_the_typescript_bytes_on_every_shared_case() {
    let zip_cases = cases("zip.json");
    assert_eq!(zip_cases.len(), 6, "every zip case");
    for zip_case in zip_cases {
        let files: Vec<ExportedFile> = zip_case["files"]
            .as_array()
            .expect("the files")
            .iter()
            .map(|file| ExportedFile {
                path: text_of(&file["path"]),
                text: text_of(&file["text"]),
            })
            .collect();
        let exported_at = zip_case["exported_at"].as_u64().expect("a time");
        let expected = STANDARD
            .decode(text_of(&zip_case["base64"]))
            .expect("the zip is base64");
        assert_eq!(
            zip_of(&files, exported_at).expect("a zip"),
            expected,
            "{}",
            zip_case["name"]
        );
    }
}

/// A diagram with the tables (by id) and relationships of a table order case.
fn document_of(tables: &[Value], relationships: &[Value]) -> Diagram {
    let mut diagram = read_json("file-format/fixtures/valid/empty.dbts.json");
    diagram["schema"]["tables"] = tables
        .iter()
        .map(|id| {
            json!({
                "id": id, "schema_id": null, "name": id, "alias": null, "comment": "",
                "color": null, "group_id": null, "columns": [], "indexes": [], "checks": [],
                "records": null,
            })
        })
        .collect();
    diagram["schema"]["relationships"] = relationships
        .iter()
        .map(|relationship| {
            json!({
                "id": relationship["id"], "name": null, "kind": relationship["kind"],
                "from": { "table_id": relationship["from"], "column_ids": [] },
                "to": { "table_id": relationship["to"], "column_ids": [] },
                "from_optional": false, "to_optional": false, "on_delete": null,
                "on_update": null, "color": null, "comment": "",
            })
        })
        .collect();
    serde_json::from_value(diagram).expect("a diagram")
}

/// The ids of the tables in order, and of the late foreign keys.
fn order_of(document: &Diagram) -> (Vec<&str>, Vec<&str>) {
    let order = tables_by_dependency(document);
    (
        order.tables.iter().map(|table| table.id.as_str()).collect(),
        order
            .late_foreign_keys
            .iter()
            .map(|relationship| relationship.id.as_str())
            .collect(),
    )
}

// AC: EX-03.1
#[test]
fn tables_go_in_the_typescript_order_on_every_shared_case() {
    let order_cases = cases("table-order.json");
    assert_eq!(order_cases.len(), 11, "every table order case");
    for order_case in order_cases {
        let list = |name: &str| order_case[name].as_array().expect("a list").clone();
        let document = document_of(&list("tables"), &list("relationships"));
        let (order, late_foreign_keys) = order_of(&document);
        let name = &order_case["name"];
        assert_eq!(json!(order), order_case["order"], "{name}");
        assert_eq!(
            json!(late_foreign_keys),
            order_case["late_foreign_keys"],
            "{name}"
        );
    }
}

// AC: EX-03.1
#[test]
fn a_chain_and_a_cycle_of_2000_tables_take_well_under_a_second() {
    let table_count = 2_000;
    let tables: Vec<Value> = (0..table_count)
        .map(|place| json!(format!("table_{place}")))
        .collect();
    let mut relationships: Vec<Value> = (0..table_count)
        .map(|place| {
            json!({
                "id": format!("key_{place}"), "kind": "many_to_one", "from": tables[place],
                "to": tables[(place + 1) % table_count],
            })
        })
        .collect();
    let cycle = document_of(&tables, &relationships);
    relationships.pop();
    let chain = document_of(&tables, &relationships);

    let started = Instant::now();
    let (chain_order, chain_late) = order_of(&chain);
    let (cycle_order, cycle_late) = order_of(&cycle);
    let elapsed = started.elapsed();

    assert_eq!(chain_order[0], "table_1999");
    assert_eq!(chain_order[1_999], "table_0");
    assert!(chain_late.is_empty(), "a chain has no late foreign key");
    assert_eq!(cycle_order[..2], ["table_0", "table_1999"]);
    assert_eq!(cycle_late, ["key_0"]);
    assert!(
        elapsed < Duration::from_millis(500),
        "2,000 tables took {elapsed:?}"
    );
}
