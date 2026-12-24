//! `patch.apply` (PG-04.3): what a link may name, what it is refused, and where its tables go. The
//! whole result of one link is in `tests/link_patch_fixtures.rs`.

use serde_json::{Value, json};

use crate::Core;
use crate::core::CoreEnvironment;
use crate::protocol::Bytes;

/// A fixed clock and random bytes that count up, so every id is another.
struct CountingEnvironment {
    next_number: u128,
}

impl CoreEnvironment for CountingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        self.next_number += 1;
        let number = self.next_number.to_be_bytes();
        for (byte, number_byte) in bytes.iter_mut().zip(number) {
            *byte = number_byte;
        }
    }
}

struct LinkSession {
    core: Core,
    environment: CountingEnvironment,
}

impl LinkSession {
    fn new(dialect: &str) -> Self {
        let mut session = Self {
            core: Core::new("9.9.9"),
            environment: CountingEnvironment { next_number: 0 },
        };
        session.new_diagram(dialect);
        session
    }

    fn new_diagram(&mut self, dialect: &str) {
        let response = self.send("new", json!({ "name": "Blog", "dialect": dialect }));
        assert_eq!(response["ok"], json!(true), "{response}");
    }

    fn send(&mut self, request_type: &str, payload: Value) -> Value {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        self.core
            .handle_message(&request, &mut self.environment)
            .pop()
            .expect("a response")
    }

    fn patch(&mut self, ops: Value) -> Value {
        self.send(
            "patch.apply",
            json!({ "ops": ops, "label": "Open the link" }),
        )
    }

    /// The diagram after a link that must open.
    fn opened(&mut self, ops: Value) -> Value {
        let response = self.patch(ops);
        assert_eq!(response["ok"], json!(true), "{response}");
        self.document()
    }

    /// The error of a link that must open nothing.
    fn refused(&mut self, ops: Value) -> Value {
        let before = self.document();
        let response = self.patch(ops);
        assert_eq!(response["ok"], json!(false), "{response}");
        assert_eq!(self.document(), before, "a refused link changes nothing");
        response["error"].clone()
    }

    fn document(&mut self) -> Value {
        let payload = json!({ "format": "dbtablesketch", "mark_saved": false });
        let response = self.send("serialize", payload);
        let Bytes(bytes) = Bytes::from_json(&response["result"]["bytes"]).expect("bytes");
        serde_json::from_slice(&bytes).expect("the file is JSON")
    }
}

fn table(id: &str) -> Value {
    json!({ "op": "table.add", "table": {
        "id": id, "name": id, "columns": [{ "id": format!("{id}.id"), "name": "id" }],
    } })
}

fn placed_table(id: &str, x: f64, y: f64) -> Value {
    let mut operation = table(id);
    operation["position"] = json!({ "x": x, "y": y });
    operation
}

fn relationship(from: &str, to: &str) -> Value {
    json!({ "op": "relationship.add", "relationship": {
        "id": format!("{from}-{to}"),
        "kind": "many_to_one",
        "from": { "table_id": from, "column_ids": [format!("{from}.id")] },
        "to": { "table_id": to, "column_ids": [format!("{to}.id")] },
    } })
}

fn id_of<'document>(document: &'document Value, kind: &str, name: &str) -> &'document str {
    document["schema"][kind]
        .as_array()
        .expect("a list")
        .iter()
        .find(|object| object["name"] == name)
        .and_then(|object| object["id"].as_str())
        .expect("an object with the name")
}

fn place_of(document: &Value, kind: &str, name: &str) -> (f64, f64) {
    let entry = &document["layout"][kind][id_of(document, kind, name)];
    let edge = |field: &str| entry[field].as_f64().expect("a position");
    (edge("x"), edge("y"))
}

// AC: PG-04.3
#[test]
fn a_failing_operation_is_named_by_its_index_and_the_links_own_ids() {
    let mut session = LinkSession::new("mysql");
    let error = session.refused(json!([table("users"), relationship("posts", "users")]));
    assert_eq!(error["code"], json!("not_found"));
    assert_eq!(error["details"]["op_index"], json!(1));
    assert_eq!(error["details"]["id"], json!("posts"));
    assert_eq!(error["message"], json!("Table posts does not exist"));

    let later = session.refused(json!([
        { "op": "column.add", "table_id": "users", "column": { "id": "name", "name": "name" } },
        table("users"),
    ]));
    assert_eq!(
        later["details"]["op_index"],
        json!(0),
        "users is made later"
    );

    let field = session.refused(json!([
        table("users"),
        { "op": "table.update", "id": "users", "set": { "name": 5 } },
    ]));
    assert_eq!(field["code"], json!("invalid_op"));
    assert_eq!(field["details"]["op_index"], json!(1));
}

// AC: PG-04.3
#[test]
fn an_id_made_twice_fails_also_after_its_object_was_deleted() {
    let mut session = LinkSession::new("mysql");
    let error = session.refused(json!([table("users"), table("users")]));
    assert_eq!(error["code"], json!("conflict"));
    assert_eq!(error["details"], json!({ "id": "users", "op_index": 1 }));
    assert_eq!(
        error["message"],
        json!("An object with id users already exists")
    );

    let deleted = json!([
        table("users"),
        { "op": "table.delete", "id": "users" },
        { "op": "table.add", "table": { "id": "users", "name": "users" } },
    ]);
    let error = session.refused(deleted);
    assert_eq!(error["code"], json!("conflict"));
    assert_eq!(error["details"], json!({ "id": "users", "op_index": 2 }));
}

#[test]
fn an_id_no_operation_refuses_itself_fails_too() {
    let mut session = LinkSession::new("mysql");
    let error = session.refused(json!([
        table("users"),
        { "op": "table.duplicate", "id": "users", "new_id": "people",
          "id_map": { "users.id": "people.id", "unknown": "other" } },
    ]));
    assert_eq!(error["details"]["op_index"], json!(1), "{error}");
}

// AC: PG-04.3
#[test]
fn whole_documents_an_empty_list_and_a_diagram_with_objects_are_refused() {
    let mut session = LinkSession::new("mysql");
    for name in ["document.replace", "objects.paste"] {
        let error = session.refused(json!([table("users"), { "op": name, "json": "{}" }]));
        assert_eq!(error["code"], json!("invalid_request"));
        assert_eq!(error["details"], json!({ "op": name, "op_index": 1 }));
    }
    assert_eq!(session.refused(json!([]))["code"], json!("invalid_request"));
    assert_eq!(
        session.refused(json!("users"))["code"],
        json!("invalid_request")
    );
    let unknown = session.refused(json!([table("users"), { "op": "table.paint" }]));
    assert_eq!(unknown["code"], json!("invalid_op"));
    assert_eq!(unknown["details"]["op_index"], json!(1));

    session.opened(json!([table("users")]));
    let error = session.refused(json!([table("posts")]));
    assert_eq!(error["code"], json!("invalid_request"));
}

// AC: PG-04.3
#[test]
fn one_undo_takes_the_link_back_and_redo_brings_the_same_objects() {
    let mut session = LinkSession::new("postgresql");
    let empty = session.document();
    let opened = session.opened(json!([
        table("users"),
        table("posts"),
        relationship("posts", "users"),
        { "op": "note.add", "note": { "id": "note" } },
        { "op": "layout.lock", "ids": ["posts"], "locked": true },
    ]));
    assert_eq!(session.send("undo", json!({}))["ok"], json!(true));
    let undone = session.document();
    assert_eq!(undone["schema"], empty["schema"]);
    assert_eq!(undone["layout"], empty["layout"]);
    assert_eq!(
        session.send("undo", json!({}))["ok"],
        json!(false),
        "one step"
    );
    assert_eq!(session.send("redo", json!({}))["ok"], json!(true));
    let redone = session.document();
    assert_eq!(redone["schema"], opened["schema"]);
    assert_eq!(redone["layout"], opened["layout"]);
}

// AC: PG-04.3
#[test]
fn the_same_link_opened_twice_shares_no_id() {
    let mut session = LinkSession::new("mysql");
    let link = json!([
        table("users"),
        table("posts"),
        relationship("posts", "users")
    ]);
    let first = session.opened(link.clone());
    session.new_diagram("mysql");
    let second = session.opened(link).to_string();
    for (kind, name) in [("tables", "users"), ("tables", "posts")] {
        let id = id_of(&first, kind, name);
        assert_ne!(id, name);
        assert!(!second.contains(id), "{id} is in both");
    }
}

// AC: PG-04.3
#[test]
fn a_table_with_a_position_stays_and_the_others_go_beside_it() {
    let mut session = LinkSession::new("mysql");
    let document = session.opened(json!([
        table("posts"),
        placed_table("users", 1000.0, 500.0),
        table("comments"),
        table("tags"),
        relationship("posts", "users"),
        relationship("comments", "posts"),
        { "op": "layout.move", "moves": [{ "id": "tags", "x": -400.0, "y": 0.0 }] },
        { "op": "layout.lock", "ids": ["comments"], "locked": true },
    ]));
    assert_eq!(place_of(&document, "tables", "users"), (1000.0, 500.0));
    assert_eq!(place_of(&document, "tables", "tags"), (-400.0, 0.0));
    let posts = place_of(&document, "tables", "posts");
    let comments = place_of(&document, "tables", "comments");
    assert!(posts.0 > 1000.0, "beside users: {posts:?}");
    assert!(comments.0 > posts.0, "right of posts: {comments:?}");
}

#[test]
fn a_copy_goes_beside_its_source_and_notes_without_tables_do_not_overlap() {
    let mut session = LinkSession::new("mysql");
    let document = session.opened(json!([
        placed_table("users", 100.0, 100.0),
        { "op": "table.duplicate", "id": "users", "new_id": "people",
          "id_map": { "users.id": "people.id" } },
    ]));
    assert_eq!(place_of(&document, "tables", "users_copy"), (140.0, 140.0));

    session.new_diagram("mysql");
    let document = session.opened(json!([
        { "op": "note.add", "note": { "id": "first", "name": "first" } },
        { "op": "note.add", "note": { "id": "second", "name": "second" } },
    ]));
    let first = place_of(&document, "notes", "first");
    let second = place_of(&document, "notes", "second");
    assert_eq!(first, (80.0, 80.0));
    assert_eq!(second, (80.0, 80.0 + 140.0 + 24.0));
}

#[test]
fn an_updated_column_keeps_its_checks_and_takes_new_ones() {
    let mut session = LinkSession::new("mysql");
    let check = |id: &str| json!({ "id": id, "name": id, "expression": "id > 0" });
    let add = json!({ "op": "check.add", "parent_id": "users.id", "check": check("first") });
    let set = |ids: [&str; 2]| {
        json!({ "op": "column.update", "id": "users.id",
                "set": { "checks": ids.map(check) } })
    };
    let document = session.opened(json!([table("users"), add, set(["first", "second"])]));
    let checks = &document["schema"]["tables"][0]["columns"][0]["checks"];
    assert_eq!(checks[1]["name"], json!("second"));
    assert_ne!(checks[0]["id"], json!("first"));
    assert_ne!(checks[0]["id"], checks[1]["id"]);

    session.new_diagram("mysql");
    let error = session.refused(json!([table("users"), add, set(["first", "users"])]));
    assert_eq!(
        error["code"],
        json!("conflict"),
        "users is a table: {error}"
    );
    assert_eq!(error["details"]["op_index"], json!(2));
}

#[test]
fn an_enum_is_named_by_the_columns_that_use_it() {
    let mut session = LinkSession::new("postgresql");
    let document = session.opened(json!([
        { "op": "schema.add", "schema": { "id": "shop", "name": "shop", "comment": "" } },
        { "op": "enum.add", "enum": { "id": "state", "schema_id": "shop", "name": "state",
          "values": [{ "name": "state", "comment": "" }], "comment": "" } },
        { "op": "table.add", "table": { "id": "orders", "schema_id": "shop", "name": "orders",
          "columns": [{ "id": "c", "name": "state",
            "type": { "enum_id": "state", "array_dims": 0 } }] } },
    ]));
    let state = id_of(&document, "enums", "state");
    let orders = &document["schema"]["tables"][0];
    assert_eq!(orders["columns"][0]["type"]["enum_id"], json!(state));
    assert_eq!(
        orders["schema_id"],
        json!(id_of(&document, "schemas", "shop"))
    );
    assert_eq!(
        document["schema"]["enums"][0]["values"][0]["name"],
        json!("state")
    );
}
