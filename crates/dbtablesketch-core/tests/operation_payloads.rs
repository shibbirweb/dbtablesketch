//! The typed operation payloads (`OperationPayload`, from which `ts-rs` generates the protocol's
//! `Operation`, CR-03.13) against real payloads: an example of every operation, each one applied
//! by the core in order on a new diagram so it is a payload the core accepts, and every operation
//! in the shared auto layout fixtures, all read into the typed enum. A payload with a field the
//! types do not know, or without one they require, is refused, so the types cannot drift from what
//! the core reads without a test failing.

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::operations::{OPERATION_TYPES, OperationPayload, TableUpdateOperation};
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

/// A clock that moves one millisecond a call and fixed random bytes, so ids the core makes are
/// new each time.
struct CountingEnvironment {
    milliseconds: u64,
}

impl CoreEnvironment for CountingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        self.milliseconds += 1;
        self.milliseconds
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

const USERS_TABLE: &str = "01900000-0000-7000-8000-000000000001";
const ORDERS_TABLE: &str = "01900000-0000-7000-8000-000000000002";
const USERS_COPY_TABLE: &str = "01900000-0000-7000-8000-000000000003";
const USER_ID_COLUMN: &str = "01900000-0000-7000-8000-000000000011";
const ORDER_ID_COLUMN: &str = "01900000-0000-7000-8000-000000000012";
const ORDER_USER_ID_COLUMN: &str = "01900000-0000-7000-8000-000000000013";
const ORDER_TOTAL_COLUMN: &str = "01900000-0000-7000-8000-000000000014";
const USER_ID_COPY_COLUMN: &str = "01900000-0000-7000-8000-000000000015";
const SALES_SCHEMA: &str = "01900000-0000-7000-8000-000000000021";
const STATUS_ENUM: &str = "01900000-0000-7000-8000-000000000022";
const ORDER_USER_INDEX: &str = "01900000-0000-7000-8000-000000000031";
const TOTAL_CHECK: &str = "01900000-0000-7000-8000-000000000032";
const ORDER_USER_RELATIONSHIP: &str = "01900000-0000-7000-8000-000000000041";
const BILLING_GROUP: &str = "01900000-0000-7000-8000-000000000051";
const PEOPLE_GROUP: &str = "01900000-0000-7000-8000-000000000052";
const TOTALS_NOTE: &str = "01900000-0000-7000-8000-000000000061";

/// The core with a new, empty MySQL diagram.
fn new_diagram_core(environment: &mut CountingEnvironment) -> Core {
    let mut core = Core::new("0.0.0");
    let created = send(
        &mut core,
        environment,
        "new",
        json!({ "name": "Shop", "dialect": "mysql" }),
    );
    assert_eq!(created["ok"], json!(true), "the diagram is made: {created}");
    core
}

fn send(
    core: &mut Core,
    environment: &mut CountingEnvironment,
    request_type: &str,
    payload: Value,
) -> Value {
    let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
    let messages = core.handle_message(&request, environment);
    messages.last().cloned().expect("a response")
}

fn bigint() -> Value {
    json!({ "name": "bigint", "params": [], "array_dims": 0 })
}

/// Operations before `objects.paste`, in an order the core applies one by one: every operation
/// of the protocol is here at least once, except `objects.paste` and the deletes.
fn building_operations() -> Vec<Value> {
    vec![
        json!({ "op": "diagram.update", "set": { "name": "Shop", "description": "Orders" } }),
        json!({ "op": "settings.update", "set": { "autosave_seconds": null, "comments_collapsed": true } }),
        json!({ "op": "dialect.change", "dialect": "postgresql" }),
        json!({ "op": "schema.add", "schema": { "id": SALES_SCHEMA, "name": "sales", "comment": "" } }),
        json!({ "op": "schema.update", "id": SALES_SCHEMA, "set": { "comment": "Sales data" } }),
        json!({
            "op": "enum.add",
            "enum": {
                "id": STATUS_ENUM,
                "schema_id": SALES_SCHEMA,
                "name": "status",
                "values": [{ "name": "new", "comment": "" }],
                "comment": "",
            },
        }),
        json!({
            "op": "enum.update",
            "id": STATUS_ENUM,
            "set": {
                "schema_id": null,
                "values": [{ "name": "new", "comment": "" }, { "name": "paid", "comment": "" }],
            },
        }),
        json!({
            "op": "table.add",
            "table": {
                "id": USERS_TABLE,
                "name": "users",
                "columns": [{ "id": USER_ID_COLUMN, "name": "id", "type": bigint(), "primary_key": true }],
            },
            "position": { "x": 0, "y": 0 },
        }),
        json!({
            "op": "table.add",
            "table": {
                "id": ORDERS_TABLE,
                "name": "orders",
                "comment": "",
                "color": null,
                "columns": [
                    { "id": ORDER_ID_COLUMN, "name": "id", "type": bigint(), "primary_key": true },
                    { "id": ORDER_USER_ID_COLUMN, "name": "user_id", "type": bigint() },
                ],
            },
        }),
        json!({ "op": "table.update", "id": USERS_TABLE, "set": { "comment": "People", "color": null, "alias": "u" } }),
        json!({
            "op": "table.duplicate",
            "id": USERS_TABLE,
            "new_id": USERS_COPY_TABLE,
            "id_map": { USER_ID_COLUMN: USER_ID_COPY_COLUMN },
            "position": { "x": 400, "y": 0 },
        }),
        json!({
            "op": "column.add",
            "table_id": ORDERS_TABLE,
            "index": 1,
            "column": {
                "id": ORDER_TOTAL_COLUMN,
                "name": "total",
                "type": { "name": "numeric", "params": [10, 2], "array_dims": 0 },
                "nullable": false,
                "default": { "kind": "number", "value": 0 },
            },
        }),
        json!({ "op": "column.update", "id": ORDER_TOTAL_COLUMN, "set": { "comment": "In cents", "default": null } }),
        json!({ "op": "column.move", "id": ORDER_TOTAL_COLUMN, "index": 2 }),
        json!({
            "op": "index.add",
            "table_id": ORDERS_TABLE,
            "index": {
                "id": ORDER_USER_INDEX,
                "name": null,
                "kind": "index",
                "method": null,
                "parts": [{ "column_id": ORDER_USER_ID_COLUMN, "order": "asc" }],
                "comment": "",
            },
        }),
        json!({ "op": "index.update", "id": ORDER_USER_INDEX, "set": { "name": "orders_user_id", "method": "btree" } }),
        json!({ "op": "index.move", "id": ORDER_USER_INDEX, "index": 0 }),
        json!({
            "op": "check.add",
            "parent_id": ORDERS_TABLE,
            "check": { "id": TOTAL_CHECK, "name": null, "expression": "total >= 0" },
        }),
        json!({ "op": "check.update", "id": TOTAL_CHECK, "set": { "name": "total_not_negative" } }),
        json!({
            "op": "relationship.add",
            "relationship": {
                "id": ORDER_USER_RELATIONSHIP,
                "kind": "many_to_one",
                "from": { "table_id": ORDERS_TABLE, "column_ids": [ORDER_USER_ID_COLUMN] },
                "to": { "table_id": USERS_TABLE, "column_ids": [USER_ID_COLUMN] },
                "on_delete": "cascade",
            },
        }),
        json!({
            "op": "relationship.update",
            "id": ORDER_USER_RELATIONSHIP,
            "set": { "name": "orders_user", "on_update": null, "from_optional": true },
        }),
        json!({ "op": "relationship.swap", "id": ORDER_USER_RELATIONSHIP }),
        json!({ "op": "relationship.swap", "id": ORDER_USER_RELATIONSHIP }),
        json!({ "op": "layout.bend", "id": ORDER_USER_RELATIONSHIP, "bend": { "dx": 10, "dy": -5 } }),
        json!({
            "op": "layout.route",
            "id": ORDER_USER_RELATIONSHIP,
            "route": { "from_side": "left", "to_side": "right", "vertical_xs": [200], "horizontal_ys": [] },
        }),
        json!({ "op": "layout.route", "id": ORDER_USER_RELATIONSHIP, "route": null }),
        json!({ "op": "layout.bend", "id": ORDER_USER_RELATIONSHIP, "bend": null }),
        json!({ "op": "layout.flow", "id": ORDER_USER_RELATIONSHIP, "reversed": true }),
        json!({ "op": "group.add", "group": { "id": BILLING_GROUP, "name": "Billing" }, "member_ids": [ORDERS_TABLE] }),
        json!({ "op": "group.update", "id": BILLING_GROUP, "set": { "color": "#3b82f6", "comment": "" } }),
        json!({
            "op": "note.add",
            "note": { "id": TOTALS_NOTE, "content": "Check totals" },
            "position": { "x": 0, "y": 300 },
        }),
        json!({ "op": "note.update", "id": TOTALS_NOTE, "set": { "font_size": "l", "name": null } }),
        json!({ "op": "group.set_members", "id": BILLING_GROUP, "member_ids": [ORDERS_TABLE, TOTALS_NOTE] }),
        json!({ "op": "group.add", "group": { "id": PEOPLE_GROUP, "name": "People", "color": null }, "member_ids": [USERS_TABLE] }),
        json!({ "op": "group.move", "id": PEOPLE_GROUP, "index": 0 }),
        json!({
            "op": "records.set",
            "table_id": USERS_TABLE,
            "records": { "columns": [USER_ID_COLUMN], "rows": [[1], [2]] },
        }),
        json!({
            "op": "records.update_cells",
            "table_id": USERS_TABLE,
            "cells": [{ "row": 0, "column_id": USER_ID_COLUMN, "value": 10 }],
        }),
        json!({ "op": "records.set", "table_id": USERS_TABLE, "records": null }),
        json!({ "op": "layout.move", "moves": [{ "id": USERS_TABLE, "x": 20, "y": 40 }] }),
        json!({ "op": "layout.resize", "id": USERS_TABLE, "width": 280 }),
        json!({ "op": "layout.resize", "id": BILLING_GROUP, "width": 600, "height": 400 }),
        json!({ "op": "layout.collapse", "ids": [USERS_TABLE], "collapsed": true }),
        json!({ "op": "layout.lock", "ids": [USERS_TABLE], "locked": true }),
        json!({ "op": "objects.recolor", "ids": [ORDERS_TABLE, BILLING_GROUP], "color": null }),
    ]
}

/// The deletes, after `objects.paste`.
fn deleting_operations() -> Vec<Value> {
    vec![
        json!({ "op": "check.delete", "id": TOTAL_CHECK }),
        json!({ "op": "index.delete", "id": ORDER_USER_INDEX }),
        json!({ "op": "column.delete", "id": ORDER_TOTAL_COLUMN }),
        json!({ "op": "relationship.delete", "id": ORDER_USER_RELATIONSHIP }),
        json!({ "op": "note.delete", "id": TOTALS_NOTE }),
        json!({ "op": "group.delete", "id": PEOPLE_GROUP, "members": "keep_members" }),
        json!({ "op": "table.delete", "id": USERS_COPY_TABLE }),
        json!({ "op": "objects.delete", "ids": [BILLING_GROUP] }),
        json!({ "op": "enum.delete", "id": STATUS_ENUM }),
        json!({ "op": "schema.delete", "id": SALES_SCHEMA }),
    ]
}

/// Applies one operation as its own batch and fails the test when the core refuses it.
fn apply_one(core: &mut Core, environment: &mut CountingEnvironment, operation: &Value) {
    let answer = send(
        core,
        environment,
        "apply",
        json!({ "label": "Example", "merge_key": null, "ops": [operation] }),
    );
    assert_eq!(
        answer["ok"],
        json!(true),
        "the core applies {operation}: {answer}"
    );
}

fn read_typed(operation: &Value) -> OperationPayload {
    serde_json::from_value(operation.clone())
        .unwrap_or_else(|error| panic!("{operation} reads as a typed operation: {error}"))
}

// AC: CR-03.13
#[test]
fn an_example_of_every_operation_the_core_applies_reads_as_a_typed_operation() {
    let mut environment = CountingEnvironment {
        milliseconds: 1_765_000_000_000,
    };
    let mut core = new_diagram_core(&mut environment);
    let mut examples = Vec::new();
    for operation in building_operations() {
        apply_one(&mut core, &mut environment, &operation);
        examples.push(operation);
    }
    let copied = send(
        &mut core,
        &mut environment,
        "clipboard.copy",
        json!({ "ids": [USERS_TABLE] }),
    );
    assert_eq!(copied["ok"], json!(true), "clipboard.copy: {copied}");
    let paste = json!({
        "op": "objects.paste",
        "json": copied["result"]["json"],
        "position": { "x": 800, "y": 0 },
        "name_copies": true,
        "renames_clashes": true,
        "links_to_diagram": [{
            "id": "link-1",
            "kind": "many_to_one",
            "from": { "table_id": USERS_TABLE, "column_ids": [USER_ID_COLUMN] },
            "to": { "table_id": USERS_TABLE, "column_ids": [USER_ID_COLUMN] },
        }],
    });
    apply_one(&mut core, &mut environment, &paste);
    examples.push(paste);
    let saved = send(
        &mut core,
        &mut environment,
        "serialize",
        json!({ "format": "dbtablesketch" }),
    );
    let Some(Bytes(bytes)) = Bytes::from_json(&saved["result"]["bytes"]) else {
        panic!("serialize gives bytes: {saved}");
    };
    let replace = json!({
        "op": "document.replace",
        "json": String::from_utf8(bytes).expect("a diagram file is text"),
    });
    apply_one(&mut core, &mut environment, &replace);
    examples.push(replace);
    for operation in deleting_operations() {
        apply_one(&mut core, &mut environment, &operation);
        examples.push(operation);
    }

    let mut covered = BTreeSet::new();
    for operation in &examples {
        read_typed(operation);
        covered.insert(operation["op"].as_str().expect("an op name").to_owned());
    }
    let every_operation: BTreeSet<String> = OPERATION_TYPES
        .iter()
        .map(|name| name.to_string())
        .collect();
    assert_eq!(covered, every_operation, "every operation has an example");
}

// AC: CR-03.13
#[test]
fn every_operation_in_the_shared_auto_layout_fixtures_reads_as_a_typed_operation() {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join("packages/core-protocol/fixtures/auto-layout");
    let mut paths: Vec<PathBuf> = fs::read_dir(&folder)
        .expect("the auto layout fixtures can be listed")
        .map(|entry| entry.expect("a fixture folder entry").path())
        .filter(|path| {
            path.extension()
                .is_some_and(|extension| extension == "json")
        })
        .collect();
    paths.sort();
    let mut operation_count = 0;
    for path in paths {
        let text = fs::read_to_string(&path).expect("a fixture can be read");
        let fixture: Value = serde_json::from_str(&text).expect("a fixture is JSON");
        for operation in fixture["operations"]
            .as_array()
            .expect("a list of operations")
        {
            read_typed(operation);
            operation_count += 1;
        }
    }
    assert!(operation_count > 0, "the fixtures hold operations");
}

// AC: CR-03.13
#[test]
fn a_payload_the_types_do_not_describe_is_refused() {
    let unknown_field = json!({ "op": "table.delete", "id": USERS_TABLE, "cascade": true });
    let missing_field = json!({ "op": "column.move", "id": ORDER_TOTAL_COLUMN });
    let unknown_operation = json!({ "op": "table.explode", "id": USERS_TABLE });
    let unknown_set_field =
        json!({ "op": "table.update", "id": USERS_TABLE, "set": { "width": 3 } });
    for operation in [
        unknown_field,
        missing_field,
        unknown_operation,
        unknown_set_field,
    ] {
        assert!(
            serde_json::from_value::<OperationPayload>(operation.clone()).is_err(),
            "{operation} is refused"
        );
    }
}

#[test]
fn a_field_set_to_null_differs_from_one_left_out() {
    let cleared =
        read_typed(&json!({ "op": "table.update", "id": USERS_TABLE, "set": { "color": null } }));
    let kept = read_typed(&json!({ "op": "table.update", "id": USERS_TABLE, "set": {} }));
    let OperationPayload::TableUpdate(TableUpdateOperation { set: cleared, .. }) = cleared else {
        panic!("a table.update");
    };
    let OperationPayload::TableUpdate(TableUpdateOperation { set: kept, .. }) = kept else {
        panic!("a table.update");
    };
    assert_eq!(cleared.color, Some(None));
    assert_eq!(kept.color, None);
}
