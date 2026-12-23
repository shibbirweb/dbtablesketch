//! Editing rules the conformance suite does not reach, driven through `Core` as the harness
//! drives it: failures carry `op_index` and change nothing, and the table and column operations'
//! cascades, names and messages match the TypeScript core's.

use serde_json::{Value, json};

use super::apply::run_operations_with;
use crate::Core;
use crate::core::tests::FixedEnvironment;
use crate::defaults::{NewDiagram, new_diagram};
use crate::model::Dialect;
use crate::protocol::ErrorCode;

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
    // Every protocol operation is registered in `OPERATIONS`, so an empty registry stands in for
    // a core that does not support one.
    let settings = serde_json::Map::new();
    let mut document = new_diagram(NewDiagram {
        id: "d-blog".to_string(),
        name: "Blog".to_string(),
        dialect: Dialect::Postgresql,
        settings: &settings,
        now: "2026-12-12T00:00:00.000Z".to_string(),
        app_version: "9.9.9".to_string(),
    })
    .expect("a new diagram");
    let before = document.clone();
    let operations = [json!({ "op": "layout.lock", "ids": ["t-users"], "locked": true })];
    let failure = run_operations_with(
        &[],
        &mut document,
        &operations,
        &mut || unreachable!(),
        &[],
        None,
    )
    .expect_err("no registered type");
    assert_eq!(failure.code, ErrorCode::Unsupported);
    assert_eq!(
        failure.message,
        "This core does not support the layout.lock operation yet"
    );
    assert_eq!(
        Value::Object(failure.details.unwrap_or_default()),
        json!({ "op": "layout.lock", "op_index": 0 })
    );
    assert_eq!(document, before);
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
    let unconvertible = session.apply(json!([{ "op": "dialect.change", "dialect": "sqlserver" }]));
    let error = error_of(&unconvertible);
    assert_eq!(error["code"], json!("unsupported"));
    assert_eq!(
        error["message"],
        json!("This core cannot convert a diagram from postgresql to sqlserver yet")
    );
    assert_eq!(
        error["details"],
        json!({ "from": "postgresql", "to": "sqlserver", "op_index": 0 })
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

// AC: DB-02.4
#[test]
fn mysql_to_mariadb_and_back_keeps_every_type_and_attribute_and_reports_nothing() {
    let mut session = EditingSession::new();
    session.apply(json!([{ "op": "dialect.change", "dialect": "mysql" }]));
    let column = |id: &str, column_type: Value| {
        json!({ "op": "column.add", "table_id": "t-users",
            "column": { "id": id, "name": id, "type": column_type } })
    };
    let added = session.apply(json!([
        column("c-kind", json!({ "name": "enum", "params": [], "array_dims": 0,
            "values": ["draft", "published"] })),
        column("c-channels", json!({ "name": "set", "params": [], "array_dims": 0,
            "values": ["email", "sms"] })),
        column("c-active", json!({ "name": "tinyint", "params": [1], "array_dims": 0 })),
        column("c-number", json!({ "name": "bigint", "params": [], "array_dims": 0 })),
        { "op": "column.update", "id": "c-number",
            "set": { "unsigned": true, "auto_increment": true } },
    ]));
    assert_eq!(added["ok"], json!(true), "{added}");
    let before = session.document();
    for dialect in ["mariadb", "mysql"] {
        let changed = session.apply(json!([{ "op": "dialect.change", "dialect": dialect }]));
        assert_eq!(
            changed["result"]["dialect_change"]["columns_without_exact_match"],
            json!([]),
            "{changed}"
        );
        let document = session.document();
        assert_eq!(document["dialect"], json!(dialect));
        assert_eq!(document["schema"], before["schema"]);
    }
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

#[test]
fn layout_changes_are_not_schema_changes_and_refuse_what_an_object_cannot_do() {
    let mut session = EditingSession::new();
    session.apply(json!([
        { "op": "note.add", "note": { "id": "n-todo", "content": "Todo" } },
    ]));
    let messages = session.send(
        "apply",
        json!({ "label": "Move", "merge_key": null, "ops": [
            { "op": "layout.move", "moves": [{ "id": "t-users", "x": 5, "y": 6 }, { "id": "n-todo", "x": 7, "y": 8 }] },
            { "op": "layout.resize", "id": "n-todo", "width": 300, "height": 200 },
            { "op": "layout.collapse", "ids": ["t-users"], "collapsed": true },
            { "op": "layout.lock", "ids": ["t-users"], "locked": true },
        ] }),
    );
    assert_eq!(messages[0]["event"], json!("changed"));
    assert_eq!(messages[0]["payload"]["schema_changed"], json!(false));
    let layout = session.document()["layout"].clone();
    assert_eq!(
        layout["tables"]["t-users"],
        json!({ "x": 5.0, "y": 6.0, "width": 240.0, "collapsed": true, "locked": true })
    );
    assert_eq!(
        layout["notes"]["n-todo"],
        json!({ "x": 7.0, "y": 8.0, "width": 300.0, "height": 200.0 })
    );
    let failures = [
        (
            json!({ "op": "layout.resize", "id": "t-users", "width": 300, "height": 10 }),
            "A table's height comes from its columns",
            json!({ "id": "t-users", "op_index": 0 }),
        ),
        (
            json!({ "op": "layout.resize", "id": "n-todo", "width": 0 }),
            "width must be a number above 0",
            json!({ "field": "width", "op_index": 0 }),
        ),
        (
            json!({ "op": "layout.collapse", "ids": ["n-todo"], "collapsed": true }),
            "A note cannot be collapsed",
            json!({ "id": "n-todo", "op_index": 0 }),
        ),
        (
            json!({ "op": "layout.lock", "ids": ["n-todo"], "locked": true }),
            "Only tables can be locked, not a note",
            json!({ "id": "n-todo", "op_index": 0 }),
        ),
        (
            json!({ "op": "layout.move", "moves": [{ "id": "c-users-id", "x": 0, "y": 0 }] }),
            "A column has no position or size of its own",
            json!({ "id": "c-users-id", "op_index": 0 }),
        ),
        (
            json!({ "op": "layout.move", "moves": [{ "x": 0, "y": 0 }] }),
            "Object undefined does not exist",
            json!({ "op_index": 0 }),
        ),
    ];
    for (operation, message, details) in failures {
        let response = session.apply(json!([operation]));
        let error = error_of(&response);
        assert_eq!(error["message"], json!(message));
        assert_eq!(error["details"], details);
    }
}

#[test]
fn a_line_has_a_bend_or_a_route_and_keeps_a_reversed_flow_when_reset() {
    let mut session = EditingSession::new();
    let line = |session: &mut EditingSession| {
        session.document()["layout"]["relationships"]["r-posts-user"].clone()
    };
    let route = json!({ "from_side": "left", "to_side": "right", "vertical_xs": [2.5, -2.5], "horizontal_ys": [10.4] });
    session.apply(json!([
        { "op": "layout.bend", "id": "r-posts-user", "bend": { "dx": 1, "dy": 2 } },
        { "op": "layout.route", "id": "r-posts-user", "route": route },
    ]));
    // Halves round up as JavaScript's Math.round does.
    assert_eq!(
        line(&mut session),
        json!({ "route": { "from_side": "left", "to_side": "right", "vertical_xs": [3.0, -2.0], "horizontal_ys": [10.0] } })
    );
    session.apply(json!([
        { "op": "layout.flow", "id": "r-posts-user", "reversed": true },
        { "op": "layout.bend", "id": "r-posts-user", "bend": null },
    ]));
    assert_eq!(line(&mut session), json!({ "flow_reversed": true }));
    session.apply(json!([{ "op": "layout.flow", "id": "r-posts-user", "reversed": false }]));
    assert_eq!(line(&mut session), Value::Null);
    let response = session.apply(json!([
        { "op": "layout.route", "id": "r-posts-user", "route": { "from_side": "up", "to_side": "left", "vertical_xs": [], "horizontal_ys": [] } },
    ]));
    assert_eq!(
        error_of(&response)["message"],
        json!(
            "layout.route: route must be null or from_side and to_side (left or right), vertical_xs and one fewer horizontal_ys"
        )
    );
}

#[test]
fn objects_delete_and_recolor_take_mixed_ids_and_refuse_what_cannot_change() {
    let mut session = EditingSession::new();
    session.apply(json!([
        { "op": "note.add", "note": { "id": "n-todo", "content": "Todo" } },
    ]));
    let recolored = session.apply(json!([
        { "op": "objects.recolor", "ids": ["t-users", "r-posts-user"], "color": "#ef4444" },
        { "op": "objects.recolor", "ids": ["n-todo"], "color": "blue" },
    ]));
    assert_eq!(recolored["ok"], json!(true), "{recolored}");
    let document = session.document();
    assert_eq!(document["schema"]["tables"][0]["color"], json!("#ef4444"));
    assert_eq!(
        document["schema"]["relationships"][0]["color"],
        json!("#ef4444")
    );
    assert_eq!(document["schema"]["notes"][0]["color"], json!("blue"));
    let failures = [
        (
            json!({ "op": "objects.recolor", "ids": ["i-posts-both"], "color": null }),
            "A index has no color",
        ),
        (
            json!({ "op": "objects.recolor", "ids": ["t-users"], "color": "red" }),
            "Tables, groups and relationships take a hex color or null",
        ),
        (
            json!({ "op": "objects.delete", "ids": ["t-users", "d-missing"] }),
            "Object d-missing does not exist",
        ),
        (
            json!({ "op": "objects.delete", "ids": [] }),
            "ids must be a list of at least one id",
        ),
    ];
    for (operation, message) in failures {
        let response = session.apply(json!([operation]));
        assert_eq!(error_of(&response)["message"], json!(message));
    }
    let diagram_id = session.document()["id"].clone();
    let response =
        session.apply(json!([{ "op": "objects.delete", "ids": ["t-posts", diagram_id] }]));
    assert_eq!(
        error_of(&response)["message"],
        json!("A diagram cannot be deleted")
    );
    assert_eq!(
        session.document()["schema"]["tables"]
            .as_array()
            .map(Vec::len),
        Some(2)
    );
    let before = session.document();
    let messages = session.send(
        "apply",
        json!({ "label": "Delete", "merge_key": null,
            "ops": [{ "op": "objects.delete", "ids": ["t-posts", "c-posts-user", "r-posts-user", "n-todo"] }] }),
    );
    assert_eq!(
        messages[0]["payload"]["removed"],
        json!([
            "r-posts-user",
            "t-posts",
            "c-posts-id",
            "c-posts-user",
            "i-posts-both",
            "n-todo"
        ])
    );
    session.send("undo", json!({}));
    assert_eq!(session.document()["schema"], before["schema"]);
    assert_eq!(session.document()["layout"], before["layout"]);
}

#[test]
fn records_update_cells_names_a_missing_row_or_column() {
    let mut session = EditingSession::new();
    let changed = session.apply(json!([
        { "op": "records.update_cells", "table_id": "t-posts", "cells": [{ "row": 1, "column_id": "c-posts-user", "value": { "expression": "now()" } }] },
    ]));
    assert_eq!(changed["ok"], json!(true), "{changed}");
    assert_eq!(
        session.document()["schema"]["tables"][1]["records"]["rows"][1],
        json!([3.0, { "expression": "now()" }])
    );
    let failures = [
        (
            json!({ "op": "records.update_cells", "table_id": "t-posts", "cells": [{ "row": 2, "column_id": "c-posts-id", "value": 1 }] }),
            "Row 2 does not exist",
            json!({ "row": 2, "op_index": 0 }),
        ),
        (
            json!({ "op": "records.update_cells", "table_id": "t-posts", "cells": [{ "row": 0, "value": 1 }] }),
            "Column undefined has no sample data",
            json!({ "op_index": 0 }),
        ),
        (
            json!({ "op": "records.update_cells", "table_id": "t-users", "cells": [] }),
            "Table t-users has no sample data to change",
            json!({ "op_index": 0 }),
        ),
        (
            json!({ "op": "records.set", "table_id": "t-users", "records": { "columns": ["c-users-id", "c-users-id"], "rows": [] } }),
            "records name a column more than once",
            json!({ "op_index": 0 }),
        ),
        (
            json!({ "op": "records.set", "table_id": "t-users", "records": { "columns": ["c-users-id"], "rows": [[1, 2]] } }),
            "Row 0 has 2 values for 1 columns",
            json!({ "row": 0, "op_index": 0 }),
        ),
        (
            json!({ "op": "records.set", "table_id": "t-users", "records": { "columns": ["c-posts-id"], "rows": [] } }),
            "Column c-posts-id is not in table t-users",
            json!({ "id": "c-posts-id", "op_index": 0 }),
        ),
    ];
    for (operation, message, details) in failures {
        let response = session.apply(json!([operation]));
        let error = error_of(&response);
        assert_eq!(error["message"], json!(message));
        assert_eq!(error["details"], details);
    }
}

#[test]
fn a_paste_makes_new_ids_joins_schemas_by_name_and_places_the_copies_at_the_position() {
    let mut session = EditingSession::new();
    let text = json!({ "name": "text", "params": [], "array_dims": 0 });
    let payload = json!({
        "format": "dbtablesketch-clipboard",
        "format_version": 1,
        "dialect": "postgresql",
        "schema": {
            "schemas": [{ "id": "s-copied", "name": "Sales", "comment": "" }],
            "enums": [{ "id": "e-copied", "schema_id": "s-copied", "name": "status", "values": [], "comment": "" }],
            "tables": [{
                "id": "t-copied", "name": "users", "schema_id": null, "group_id": "g-copied",
                "columns": [
                    { "id": "c-copied-id", "name": "id", "type": text },
                    { "id": "c-copied-status", "name": "status", "type": { "enum_id": "e-copied", "array_dims": 0 } },
                ],
                "indexes": [{ "id": "i-copied", "name": null, "kind": "index", "method": null,
                    "parts": [{ "column_id": "c-copied-status", "order": "asc" }], "comment": "" }],
                "records": { "columns": ["c-copied-id"], "rows": [["a"]] },
            }],
            "relationships": [],
            "groups": [{ "id": "g-copied", "name": "People", "color": null, "comment": "" }],
            "notes": [{ "id": "n-copied", "name": null, "content": "Hi", "color": "blue", "font_size": "s", "group_id": "g-copied" }],
        },
        "layout": {
            "tables": { "t-copied": { "x": 100, "y": 50, "width": 260, "collapsed": false, "locked": true } },
            "groups": { "g-copied": { "x": 80, "y": 30, "width": 400, "height": 300, "collapsed": false } },
            "notes": {},
            "relationships": {},
        },
    });
    let before = session.document();
    let response = session.apply(json!([
        { "op": "objects.paste", "json": payload.to_string(), "position": { "x": 0, "y": 0 }, "name_copies": true },
    ]));
    assert_eq!(response["ok"], json!(true), "{response}");
    let after = session.document();
    let schema = &after["schema"];
    let table = &schema["tables"][2];
    assert_eq!(table["name"], json!("users_copy"));
    assert_ne!(table["id"], json!("t-copied"));
    let new_group_id = &schema["groups"][0]["id"];
    assert_ne!(new_group_id, &json!("g-copied"));
    assert_eq!(&table["group_id"], new_group_id);
    assert_eq!(&schema["notes"][0]["group_id"], new_group_id);
    let new_enum_id = &schema["enums"][0]["id"];
    assert_eq!(
        &schema["enums"][0]["schema_id"],
        &schema["schemas"][0]["id"]
    );
    assert_eq!(&table["columns"][1]["type"]["enum_id"], new_enum_id);
    assert_eq!(
        &table["indexes"][0]["parts"][0]["column_id"],
        &table["columns"][1]["id"]
    );
    assert_eq!(&table["records"]["columns"][0], &table["columns"][0]["id"]);
    let table_id = table["id"].as_str().expect("an id").to_string();
    assert_eq!(
        after["layout"]["tables"][&table_id],
        json!({ "x": 20.0, "y": 20.0, "width": 260.0, "collapsed": false, "locked": false })
    );
    let group_id = new_group_id.as_str().expect("an id");
    assert_eq!(after["layout"]["groups"][group_id]["x"], json!(0.0));
    session.send("undo", json!({}));
    assert_eq!(session.document()["schema"], before["schema"]);
    assert_eq!(session.document()["layout"], before["layout"]);
    session.send("redo", json!({}));
    assert_eq!(session.document()["schema"], after["schema"]);
    let refused = session.apply(json!([
        { "op": "objects.paste", "json": "{\"tables\": []}", "position": { "x": 0, "y": 0 } },
    ]));
    assert_eq!(error_of(&refused)["code"], json!("invalid_op"));
}

// AC: DM-08.3
#[test]
fn diagram_update_refuses_a_name_that_is_empty_after_trimming_spaces() {
    let mut session = EditingSession::new();
    let before = session.document();
    for blank_name in ["", "   ", "\t\n ", "\u{feff} "] {
        let response = session.apply(json!([
            { "op": "diagram.update", "set": { "name": blank_name } },
        ]));
        let error = error_of(&response);
        assert_eq!(error["code"], json!("invalid_op"));
        assert_eq!(error["details"]["field"], json!("name"));
        assert_eq!(session.document(), before);
    }
    let renamed = session.apply(json!([
        { "op": "diagram.update", "set": { "name": "  Shop  " } },
    ]));
    assert_eq!(renamed["ok"], json!(true), "{renamed}");
    assert_eq!(session.document()["name"], json!("  Shop  "));
}

// AC: DB-15.2
#[test]
fn nvarchar_max_keeps_max_through_an_update_a_save_and_an_open() {
    let mut session = EditingSession::new();
    session.send("new", json!({ "name": "Shop", "dialect": "sqlserver" }));
    let nvarchar_max = json!({ "name": "nvarchar", "params": ["max"], "array_dims": 0 });
    session.apply(json!([
        { "op": "table.add", "table": { "id": "t-notes", "name": "notes", "columns": [
            { "id": "c-notes-body", "name": "body" },
        ] } },
        { "op": "column.update", "id": "c-notes-body", "set": { "type": nvarchar_max } },
    ]));
    let saved = session.send("serialize", json!({ "format": "dbtablesketch" }));
    let bytes = saved.last().expect("a response")["result"]["bytes"].clone();
    let opened = session.send("open", json!({ "bytes": bytes }));
    assert_eq!(opened.last().expect("a response")["ok"], json!(true));
    let document = session.document();
    assert_eq!(
        document["schema"]["tables"][0]["columns"][0]["type"],
        nvarchar_max
    );
}
