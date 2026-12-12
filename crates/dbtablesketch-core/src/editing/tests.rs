//! Editing rules the conformance suite does not reach, driven through `Core` as the harness
//! drives it: failures carry `op_index` and change nothing, and the table and column operations'
//! cascades, names and messages match the TypeScript core's.

use serde_json::{Value, json};

use crate::Core;
use crate::core::tests::FixedEnvironment;

/// A core with a new PostgreSQL diagram and a `users` table (`id`, `email`) and a `posts`
/// table (`id`, `user_id`) with an index on `user_id`, a relationship and sample data.
struct EditingSession {
    core: Core,
    environment: FixedEnvironment,
    next_request_id: u64,
}

impl EditingSession {
    fn new() -> Self {
        let mut session = Self {
            core: Core::new("9.9.9"),
            environment: FixedEnvironment::new(),
            next_request_id: 1,
        };
        session.send("new", json!({ "name": "Blog", "dialect": "postgresql" }));
        let bigint = json!({ "name": "bigint", "params": [], "array_dims": 0 });
        session.apply(json!([
            { "op": "table.add", "table": { "id": "t-users", "name": "users", "columns": [
                { "id": "c-users-id", "name": "id", "type": bigint, "primary_key": true },
                { "id": "c-users-email", "name": "email" },
            ] } },
            { "op": "table.add", "table": {
                "id": "t-posts",
                "name": "posts",
                "columns": [
                    { "id": "c-posts-id", "name": "id" },
                    { "id": "c-posts-user", "name": "user_id" },
                ],
                "indexes": [{
                    "id": "i-posts-both", "name": null, "kind": "index", "method": null,
                    "parts": [
                        { "column_id": "c-posts-id", "order": "asc" },
                        { "column_id": "c-posts-user", "order": "desc" },
                    ],
                    "comment": "",
                }],
                "records": { "columns": ["c-posts-id", "c-posts-user"], "rows": [[1, 2], [3, 4]] },
            }, "position": { "x": 300, "y": 0 } },
        ]));
        session.document_mut_relationship();
        session
    }

    /// Adds the posts to users relationship straight into the document, since relationship
    /// operations come in a later part.
    fn document_mut_relationship(&mut self) {
        let open = self.core_state().open.as_mut().expect("a document");
        open.diagram.schema.relationships.push(
            serde_json::from_value(json!({
                "id": "r-posts-user", "name": null, "kind": "many_to_one",
                "from": { "table_id": "t-posts", "column_ids": ["c-posts-user"] },
                "to": { "table_id": "t-users", "column_ids": ["c-users-id"] },
                "from_optional": false, "to_optional": false,
                "on_delete": null, "on_update": null, "color": null, "comment": "",
            }))
            .expect("a relationship"),
        );
    }

    fn core_state(&mut self) -> &mut crate::session::CoreState {
        self.core.state_for_tests()
    }

    /// Sends a request and returns every message it caused, the response last.
    fn send(&mut self, request_type: &str, payload: Value) -> Vec<Value> {
        let request = json!({
            "v": 1, "id": self.next_request_id, "type": request_type, "payload": payload,
        });
        self.next_request_id += 1;
        self.core.handle_message(&request, &mut self.environment)
    }

    fn apply(&mut self, ops: Value) -> Value {
        let messages = self.send(
            "apply",
            json!({ "label": "Edit", "merge_key": null, "ops": ops }),
        );
        messages.last().expect("a response").clone()
    }

    fn document(&mut self) -> Value {
        let open = self.core_state().open.as_ref().expect("a document");
        serde_json::to_value(&open.diagram).expect("a diagram serializes")
    }
}

fn error_of(response: &Value) -> &Value {
    assert_eq!(
        response["ok"],
        json!(false),
        "expected a failure: {response}"
    );
    &response["error"]
}

#[test]
fn a_failing_operation_rolls_the_batch_back_and_names_its_position() {
    let mut session = EditingSession::new();
    let before = session.document();
    let response = session.apply(json!([
        { "op": "table.update", "id": "t-users", "set": { "name": "accounts" } },
        { "op": "column.delete", "id": "c-posts-user" },
        { "op": "column.move", "id": "c-users-id", "index": 2 },
    ]));
    let error = error_of(&response);
    assert_eq!(error["code"], json!("invalid_op"));
    assert_eq!(
        error["message"],
        json!("column.move: index must be a whole number from 0 to 1")
    );
    assert_eq!(error["details"], json!({ "index": 2, "op_index": 2 }));
    assert_eq!(session.document(), before);
}

#[test]
fn a_known_operation_without_a_registered_type_is_unsupported() {
    let mut session = EditingSession::new();
    let response = session.apply(json!([{ "op": "note.add", "note": { "id": "n-1" } }]));
    let error = error_of(&response);
    assert_eq!(error["code"], json!("unsupported"));
    assert_eq!(error["details"], json!({ "op": "note.add", "op_index": 0 }));
}

#[test]
fn flagging_a_second_primary_key_fails_with_conflict_naming_the_key() {
    let mut session = EditingSession::new();
    let response = session.apply(json!([
        { "op": "column.update", "id": "c-users-email", "set": { "primary_key": true } },
    ]));
    let error = error_of(&response);
    assert_eq!(error["code"], json!("conflict"));
    assert_eq!(
        error["message"],
        json!("Table users already has a primary key (its column id); a table can have only one")
    );
    assert_eq!(
        error["details"],
        json!({ "id": "t-users", "column_id": "c-users-id", "op_index": 0 })
    );
}

#[test]
fn deleting_a_column_trims_index_parts_relationships_and_sample_data_and_undo_restores_them() {
    let mut session = EditingSession::new();
    let before = session.document();
    let messages = session.send(
        "apply",
        json!({ "label": "Delete", "merge_key": null, "ops": [{ "op": "column.delete", "id": "c-posts-user" }] }),
    );
    let after = session.document();
    let posts = &after["schema"]["tables"][1];
    assert_eq!(
        posts["indexes"][0]["parts"],
        json!([{ "column_id": "c-posts-id", "order": "asc" }])
    );
    assert_eq!(
        posts["records"],
        json!({ "columns": ["c-posts-id"], "rows": [[1.0], [3.0]] })
    );
    assert_eq!(after["schema"]["relationships"], json!([]));
    let changed = &messages[0];
    assert_eq!(changed["event"], json!("changed"));
    assert_eq!(
        changed["payload"]["ids"],
        json!([
            "r-posts-user",
            "t-posts",
            "t-users",
            "i-posts-both",
            "c-posts-user"
        ])
    );
    assert_eq!(
        changed["payload"]["removed"],
        json!(["r-posts-user", "c-posts-user"])
    );
    session.send("undo", json!({}));
    let mut restored = session.document();
    restored["meta"] = before["meta"].clone();
    assert_eq!(restored, before);
}

#[test]
fn duplicates_are_named_like_pastes_and_never_locked() {
    let mut session = EditingSession::new();
    let id_map = json!({ "c-users-id": "c-2-id", "c-users-email": "c-2-email" });
    if let Some(layout) = session
        .core_state()
        .open
        .as_mut()
        .and_then(|open| open.diagram.layout.tables.get_mut("t-users"))
    {
        layout.locked = true;
    }
    let first = session.apply(json!([
        { "op": "table.duplicate", "id": "t-users", "new_id": "t-2", "id_map": id_map },
    ]));
    assert_eq!(first["ok"], json!(true), "{first}");
    let id_map = json!({ "c-users-id": "c-3-id", "c-users-email": "c-3-email" });
    session.apply(json!([
        { "op": "table.duplicate", "id": "t-users", "new_id": "t-3", "id_map": id_map },
    ]));
    let document = session.document();
    assert_eq!(document["schema"]["tables"][2]["name"], json!("users_copy"));
    assert_eq!(
        document["schema"]["tables"][3]["name"],
        json!("users_copy_2")
    );
    assert_eq!(
        document["layout"]["tables"]["t-2"],
        json!({ "x": 40.0, "y": 40.0, "width": 240.0, "collapsed": false, "locked": false })
    );
    let missing = session.apply(json!([
        { "op": "table.duplicate", "id": "t-users", "new_id": "t-4", "id_map": {} },
    ]));
    assert_eq!(
        error_of(&missing)["message"],
        json!("table.duplicate: id_map has no new id for c-users-id")
    );
}

#[test]
fn new_tables_take_the_palette_color_after_the_last_one() {
    let mut session = EditingSession::new();
    let document = session.document();
    assert_eq!(document["schema"]["tables"][0]["color"], json!("#2563eb"));
    assert_eq!(document["schema"]["tables"][1]["color"], json!("#0284c7"));
}

#[test]
fn a_missing_id_is_named_as_javascript_names_it() {
    let mut session = EditingSession::new();
    let response = session.apply(json!([{ "op": "table.update", "set": { "name": "x" } }]));
    let error = error_of(&response);
    assert_eq!(error["message"], json!("Table undefined does not exist"));
    assert_eq!(error["details"], json!({ "op_index": 0 }));
}

#[test]
fn undo_and_redo_restore_the_revision_events_and_labels() {
    let mut session = EditingSession::new();
    session.send(
        "apply",
        json!({ "label": "Rename", "merge_key": null, "ops": [{ "op": "table.update", "id": "t-users", "set": { "name": "people" } }] }),
    );
    let undone = session.send("undo", json!({}));
    let events: Vec<&Value> = undone.iter().map(|message| &message["event"]).collect();
    // The diagram was dirty before and stays dirty, so no `dirty` event.
    assert_eq!(events, [&json!("changed"), &json!("history"), &Value::Null]);
    assert_eq!(
        undone[1]["payload"],
        json!({ "can_undo": true, "can_redo": true, "undo_label": "Edit", "redo_label": "Rename" })
    );
    let redone = session.send("redo", json!({}));
    assert_eq!(
        redone.last().expect("a response")["result"],
        json!({ "revision": 4 })
    );
    assert_eq!(
        session.document()["schema"]["tables"][0]["name"],
        json!("people")
    );
}
