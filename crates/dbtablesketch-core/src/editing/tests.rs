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
            { "op": "relationship.add", "relationship": {
                "id": "r-posts-user", "kind": "many_to_one",
                "from": { "table_id": "t-posts", "column_ids": ["c-posts-user"] },
                "to": { "table_id": "t-users", "column_ids": ["c-users-id"] },
            } },
        ]));
        session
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
    let response =
        session.apply(json!([{ "op": "layout.lock", "ids": ["t-users"], "locked": true }]));
    let error = error_of(&response);
    assert_eq!(error["code"], json!("unsupported"));
    assert_eq!(
        error["details"],
        json!({ "op": "layout.lock", "op_index": 0 })
    );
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

#[test]
fn index_and_check_failures_read_as_the_typescript_core_writes_them() {
    let mut session = EditingSession::new();
    let foreign_part = session.apply(
        json!([{ "op": "index.add", "table_id": "t-users", "index": {
        "id": "i-users-other", "name": null, "kind": "index", "method": null,
        "parts": [{ "column_id": "c-posts-id", "order": "asc" }], "comment": "",
    } }]),
    );
    let error = error_of(&foreign_part);
    assert_eq!(error["code"], json!("not_found"));
    assert_eq!(
        error["message"],
        json!("index.add: column c-posts-id is not in table t-users")
    );
    let moved_too_far =
        session.apply(json!([{ "op": "index.move", "id": "i-posts-both", "index": 1 }]));
    assert_eq!(
        error_of(&moved_too_far)["message"],
        json!("index.move: index must be from 0 to 0")
    );
    let no_parent = session.apply(json!([{ "op": "check.add", "parent_id": "nope",
        "check": { "id": "k-1", "name": null, "expression": "1 = 1" } }]));
    let error = error_of(&no_parent);
    assert_eq!(error["message"], json!("No table or column has id nope"));
    assert_eq!(error["details"], json!({ "id": "nope", "op_index": 0 }));

    let added = session.apply(json!([
        { "op": "check.add", "parent_id": "t-users",
          "check": { "id": "k-1", "name": null, "expression": "1 = 1" } },
        { "op": "check.update", "id": "k-1", "set": { "name": "always" } },
    ]));
    assert_eq!(added["ok"], json!(true), "{added}");
    assert_eq!(
        session.document()["schema"]["tables"][0]["checks"],
        json!([{ "id": "k-1", "name": "always", "expression": "1 = 1" }])
    );
    session.apply(json!([{ "op": "check.delete", "id": "k-1" }]));
    assert_eq!(
        session.document()["schema"]["tables"][0]["checks"],
        json!([])
    );
}

#[test]
fn deleting_a_schema_moves_its_tables_and_enums_and_a_used_enum_is_kept() {
    let mut session = EditingSession::new();
    let set_up = session.apply(json!([
        { "op": "schema.add", "schema": { "id": "s-auth", "name": "auth" } },
        { "op": "enum.add", "enum": { "id": "e-role", "name": "role", "schema_id": "s-auth" } },
        { "op": "table.update", "id": "t-users", "set": { "schema_id": "s-auth" } },
        { "op": "column.update", "id": "c-users-email",
          "set": { "type": { "enum_id": "e-role", "array_dims": 0 } } },
    ]));
    assert_eq!(set_up["ok"], json!(true), "{set_up}");
    let used = session.apply(json!([{ "op": "enum.delete", "id": "e-role" }]));
    let error = error_of(&used);
    assert_eq!(error["code"], json!("conflict"));
    assert_eq!(
        error["message"],
        json!("Enum e-role is still used by 1 columns")
    );
    assert_eq!(
        error["details"],
        json!({ "id": "e-role", "column_ids": ["c-users-email"], "op_index": 0 })
    );
    let before = session.document();
    session.apply(json!([{ "op": "schema.delete", "id": "s-auth" }]));
    let after = session.document();
    assert_eq!(after["schema"]["schemas"], json!([]));
    assert_eq!(after["schema"]["tables"][0]["schema_id"], Value::Null);
    assert_eq!(after["schema"]["enums"][0]["schema_id"], Value::Null);
    session.send("undo", json!({}));
    assert_eq!(session.document()["schema"], before["schema"]);
}

#[test]
fn dialect_change_refuses_unknown_and_unconvertible_dialects() {
    let mut session = EditingSession::new();
    let unknown = session.apply(json!([{ "op": "dialect.change", "dialect": "oracle" }]));
    assert_eq!(
        error_of(&unknown)["message"],
        json!("dialect.change: unknown dialect oracle")
    );
    let unconvertible = session.apply(json!([{ "op": "dialect.change", "dialect": "sqlite" }]));
    let error = error_of(&unconvertible);
    assert_eq!(error["code"], json!("unsupported"));
    assert_eq!(
        error["message"],
        json!("This core cannot convert a diagram from postgresql to sqlite yet")
    );
    assert_eq!(
        error["details"],
        json!({ "from": "postgresql", "to": "sqlite", "op_index": 0 })
    );
    let same = session.apply(json!([{ "op": "dialect.change", "dialect": "postgresql" }]));
    assert_eq!(
        same["result"]["dialect_change"],
        json!({ "from": "postgresql", "to": "postgresql", "columns_without_exact_match": [] })
    );
    let other_edit = session
        .apply(json!([{ "op": "table.update", "id": "t-users", "set": { "name": "people" } }]));
    assert!(other_edit["result"].get("dialect_change").is_none());
}

#[test]
fn values_on_a_column_become_a_named_enum_numbered_past_taken_names() {
    let mut session = EditingSession::new();
    let to_mysql = session.apply(json!([{ "op": "dialect.change", "dialect": "mysql" }]));
    assert_eq!(to_mysql["ok"], json!(true), "{to_mysql}");
    session.apply(json!([
        { "op": "enum.add", "enum": { "id": "e-taken", "name": "USERS_EMAIL" } },
        { "op": "column.update", "id": "c-users-email", "set": { "type": {
            "name": "set", "params": [], "array_dims": 0, "values": ["a", "b"],
        } } },
    ]));
    let to_postgresql = session.apply(json!([{ "op": "dialect.change", "dialect": "postgresql" }]));
    let document = session.document();
    let enums = document["schema"]["enums"].as_array().expect("enums");
    assert_eq!(enums.len(), 2);
    assert_eq!(enums[1]["name"], json!("users_email_2"));
    assert_eq!(
        document["schema"]["tables"][0]["columns"][1]["type"],
        json!({ "enum_id": enums[1]["id"], "array_dims": 0 })
    );
    let report = &to_postgresql["result"]["dialect_change"]["columns_without_exact_match"];
    assert_eq!(report[0]["column_id"], json!("c-users-email"));
    assert_eq!(report[0]["old_type"], json!("set"));
    assert_eq!(report[0]["new_type"], json!("users_email_2"));
}

#[test]
fn groups_are_placed_around_their_members_and_take_members_from_other_groups() {
    let mut session = EditingSession::new();
    let both = session.apply(json!([{ "op": "group.add",
        "group": { "id": "g-all", "name": "All" }, "member_ids": ["t-users", "t-posts"] }]));
    assert_eq!(both["ok"], json!(true), "{both}");
    // users at 0, 0 and posts at 300, 0, each 240 wide and 86 high, with 40 around them.
    assert_eq!(
        session.document()["layout"]["groups"]["g-all"],
        json!({ "x": -40.0, "y": -40.0, "width": 620.0, "height": 166.0, "collapsed": false })
    );
    let messages = session.send(
        "apply",
        json!({ "label": "Group", "merge_key": null, "ops": [{ "op": "group.add",
            "group": { "id": "g-posts", "name": "Posts", "color": "#22c55e" },
            "member_ids": ["t-posts"] }] }),
    );
    assert_eq!(
        messages[0]["payload"]["ids"],
        json!(["g-all", "t-posts", "g-posts"])
    );
    let document = session.document();
    assert_eq!(document["schema"]["tables"][0]["group_id"], json!("g-all"));
    assert_eq!(
        document["schema"]["tables"][1]["group_id"],
        json!("g-posts")
    );
    assert_eq!(
        document["schema"]["groups"][1],
        json!({ "id": "g-posts", "name": "Posts", "color": "#22c55e", "comment": "" })
    );
    session.apply(
        json!([{ "op": "group.add", "group": { "id": "g-empty", "name": "Empty" },
        "member_ids": [] }]),
    );
    assert_eq!(
        session.document()["layout"]["groups"]["g-empty"],
        json!({ "x": 0.0, "y": 0.0, "width": 400.0, "height": 300.0, "collapsed": false })
    );

    let failures = [
        (
            json!({ "op": "group.add", "group": { "id": "g-x", "name": "X" }, "member_ids": "t-users" }),
            "invalid_op",
            "member_ids must be a list of table and note ids",
        ),
        (
            json!({ "op": "group.add", "group": { "id": "g-x", "name": "X" }, "member_ids": ["c-users-id"] }),
            "invalid_op",
            "Only tables and notes join groups, not a column",
        ),
        (
            json!({ "op": "group.set_members", "id": "g-all", "member_ids": [7] }),
            "not_found",
            "Object 7 does not exist",
        ),
        (
            json!({ "op": "group.add", "group": { "id": "g-x" }, "member_ids": [] }),
            "invalid_op",
            "group.add: a new group needs a name",
        ),
        (
            json!({ "op": "group.move", "id": "g-all", "index": 3 }),
            "invalid_op",
            "group.move: index must be a whole number from 0 to 2",
        ),
        (
            json!({ "op": "group.delete", "id": "g-all", "members": "all" }),
            "invalid_op",
            r#"group.delete: members must be "keep_members" or "delete_members""#,
        ),
    ];
    for (operation, code, message) in failures {
        let response = session.apply(json!([operation]));
        let error = error_of(&response);
        assert_eq!(error["code"], json!(code), "{operation}");
        assert_eq!(error["message"], json!(message), "{operation}");
    }
}

#[test]
fn deleting_a_group_with_its_members_takes_their_relationships_and_notes_and_undo_restores_them() {
    let mut session = EditingSession::new();
    let set_up = session.apply(json!([
        { "op": "group.add", "group": { "id": "g-posts", "name": "Posts" }, "member_ids": ["t-posts"] },
        { "op": "note.add", "note": { "id": "n-todo", "content": "Todo", "group_id": "g-posts" } },
    ]));
    assert_eq!(set_up["ok"], json!(true), "{set_up}");
    let before = session.document();
    let messages = session.send(
        "apply",
        json!({ "label": "Delete", "merge_key": null,
            "ops": [{ "op": "group.delete", "id": "g-posts", "members": "delete_members" }] }),
    );
    assert_eq!(
        messages[0]["payload"]["removed"],
        json!([
            "r-posts-user",
            "t-posts",
            "c-posts-id",
            "c-posts-user",
            "i-posts-both",
            "g-posts",
            "n-todo"
        ])
    );
    let after = session.document();
    assert_eq!(after["schema"]["tables"].as_array().map(Vec::len), Some(1));
    assert_eq!(after["schema"]["relationships"], json!([]));
    assert_eq!(after["schema"]["notes"], json!([]));
    assert_eq!(after["schema"]["groups"], json!([]));
    assert_eq!(after["layout"]["notes"], json!({}));
    assert_eq!(after["layout"]["groups"], json!({}));
    session.send("undo", json!({}));
    let restored = session.document();
    assert_eq!(restored["schema"], before["schema"]);
    assert_eq!(restored["layout"], before["layout"]);
}

#[test]
fn relationship_and_note_failures_read_as_the_typescript_core_writes_them() {
    let mut session = EditingSession::new();
    let foreign_column = session.apply(json!([{ "op": "relationship.add", "relationship": {
        "id": "r-2", "kind": "many_to_one",
        "from": { "table_id": "t-posts", "column_ids": ["c-posts-user"] },
        "to": { "table_id": "t-users", "column_ids": ["c-posts-id"] },
    } }]));
    let error = error_of(&foreign_column);
    assert_eq!(error["code"], json!("not_found"));
    assert_eq!(
        error["message"],
        json!("Column c-posts-id of the to end is not a column of table t-users")
    );
    assert_eq!(
        error["details"],
        json!({ "id": "c-posts-id", "table_id": "t-users", "op_index": 0 })
    );
    let no_kind = session.apply(json!([{ "op": "relationship.add", "relationship": {
        "id": "r-2",
        "from": { "table_id": "t-posts", "column_ids": ["c-posts-user"] },
        "to": { "table_id": "t-users", "column_ids": ["c-users-id"] },
    } }]));
    assert_eq!(
        error_of(&no_kind)["message"],
        json!("relationship.add: a new relationship needs id, kind, from and to")
    );

    let swapped = session.apply(json!([
        { "op": "relationship.update", "id": "r-posts-user", "set": { "from_optional": true } },
        { "op": "relationship.swap", "id": "r-posts-user" },
    ]));
    assert_eq!(swapped["ok"], json!(true), "{swapped}");
    let relationship = &session.document()["schema"]["relationships"][0];
    assert_eq!(relationship["from"]["table_id"], json!("t-users"));
    assert_eq!(relationship["to"]["table_id"], json!("t-posts"));
    assert_eq!(relationship["from_optional"], json!(false));
    assert_eq!(relationship["to_optional"], json!(true));

    let no_group = session.apply(json!([{ "op": "note.add",
        "note": { "id": "n-1", "group_id": "g-none" } }]));
    let error = error_of(&no_group);
    assert_eq!(error["code"], json!("not_found"));
    assert_eq!(error["message"], json!("Group g-none does not exist"));
    let no_id = session.apply(json!([{ "op": "note.add", "note": { "content": "Hi" } }]));
    assert_eq!(
        error_of(&no_id)["message"],
        json!("note.add: a new note needs an id")
    );
    let added = session.apply(json!([{ "op": "note.add", "note": { "id": "n-1" } }]));
    assert_eq!(added["ok"], json!(true), "{added}");
    let document = session.document();
    assert_eq!(
        document["schema"]["notes"][0],
        json!({ "id": "n-1", "name": null, "content": "", "color": "yellow", "font_size": "m", "group_id": null })
    );
    assert_eq!(
        document["layout"]["notes"]["n-1"],
        json!({ "x": 0.0, "y": 0.0, "width": 220.0, "height": 140.0 })
    );
}
