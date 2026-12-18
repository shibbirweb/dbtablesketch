//! The viewing requests on a small blog diagram built with operations, checked against what the
//! TypeScript core answers for the same steps (`viewing-requests.ts`, `render-data.ts`).

use std::collections::HashSet;

use serde_json::{Value, json};

use crate::Core;
use crate::core::tests::FixedEnvironment;
use crate::rendering::{Detail, RenderContext, render_objects};

/// A core and the requests sent to it.
struct ViewingSession {
    core: Core,
    environment: FixedEnvironment,
    next_request_id: u64,
}

impl ViewingSession {
    /// A session with the blog diagram open: users (0, 0), posts (600, 0) in the Content group,
    /// a note and a relationship from posts to users.
    fn with_blog() -> Self {
        let mut session = Self {
            core: Core::new("9.9.9"),
            environment: FixedEnvironment::new(),
            next_request_id: 1,
        };
        session.result("new", json!({ "name": "Blog", "dialect": "postgresql" }));
        session.apply(json!([
            { "op": "enum.add", "enum": {
                "id": "e-status", "schema_id": null, "name": "post_status",
                "values": [{ "name": "draft", "comment": "" }, { "name": "published", "comment": "" }],
                "comment": "",
            } },
            { "op": "table.add", "table": { "id": "t-users", "name": "users", "comment": "People", "columns": [
                { "id": "c-users-id", "name": "id", "primary_key": true },
                { "id": "c-users-email", "name": "email", "comment": "Where we write" },
            ] } },
            { "op": "table.add", "table": { "id": "t-posts", "name": "posts", "columns": [
                { "id": "c-posts-id", "name": "id", "primary_key": true },
                { "id": "c-posts-user", "name": "user_id" },
                { "id": "c-posts-status", "name": "status",
                  "type": { "enum_id": "e-status", "array_dims": 0 } },
            ] } },
            { "op": "relationship.add", "relationship": {
                "id": "r-user-posts", "kind": "many_to_one",
                "from": { "table_id": "t-posts", "column_ids": ["c-posts-user"] },
                "to": { "table_id": "t-users", "column_ids": ["c-users-id"] },
            } },
            { "op": "layout.move", "moves": [
                { "id": "t-users", "x": 0, "y": 0 },
                { "id": "t-posts", "x": 600, "y": 0 },
            ] },
            { "op": "group.add", "group": { "id": "g-content", "name": "Content" },
              "member_ids": ["t-posts"] },
            { "op": "note.add", "note": { "id": "n-todo", "content": "Add tags\nlater" },
              "position": { "x": 50, "y": 400 } },
        ]));
        session
    }

    /// Sends a request and returns every message the core sends back: events, then the response.
    fn send_for_messages(&mut self, request_type: &str, payload: Value) -> Vec<Value> {
        let request = json!({
            "v": 1, "id": self.next_request_id, "type": request_type, "payload": payload,
        });
        self.next_request_id += 1;
        self.core.handle_message(&request, &mut self.environment)
    }

    /// Sends a request and returns its response.
    fn send(&mut self, request_type: &str, payload: Value) -> Value {
        let messages = self.send_for_messages(request_type, payload);
        messages.last().cloned().expect("a response")
    }

    /// Applies operations and returns the `changed` event's `upserted`.
    fn upserted_after(&mut self, ops: Value) -> Value {
        let messages = self.send_for_messages(
            "apply",
            json!({ "label": "Edit", "merge_key": null, "ops": ops }),
        );
        messages
            .iter()
            .find(|message| message["event"] == json!("changed"))
            .map(|changed| changed["payload"]["upserted"].clone())
            .unwrap_or_else(|| panic!("apply sent no changed event: {messages:?}"))
    }

    /// Sends a request that must succeed and returns its result.
    fn result(&mut self, request_type: &str, payload: Value) -> Value {
        let response = self.send(request_type, payload);
        assert_eq!(response["ok"], json!(true), "{request_type}: {response}");
        response["result"].clone()
    }

    /// Sends a request that must fail and returns its error.
    fn error(&mut self, request_type: &str, payload: Value) -> Value {
        let response = self.send(request_type, payload);
        assert_eq!(response["ok"], json!(false), "{request_type}: {response}");
        response["error"].clone()
    }

    fn apply(&mut self, ops: Value) {
        self.result(
            "apply",
            json!({ "label": "Edit", "merge_key": null, "ops": ops }),
        );
    }

    fn entry(&mut self, id: &str) -> Value {
        let entries = self.result("index.get", json!({}))["entries"].clone();
        entries
            .as_array()
            .and_then(|entries| entries.iter().find(|entry| entry["id"] == json!(id)))
            .cloned()
            .unwrap_or(Value::Null)
    }
}

fn ids_of(list: &Value) -> Vec<&str> {
    list.as_array()
        .map(|items| {
            items
                .iter()
                .filter_map(|item| item["id"].as_str())
                .collect()
        })
        .unwrap_or_default()
}

fn rendered<'render>(render: &'render Value, id: &str) -> &'render Value {
    render
        .as_array()
        .and_then(|items| items.iter().find(|item| item["id"] == json!(id)))
        .unwrap_or(&Value::Null)
}

#[test]
fn index_get_lists_groups_then_tables_then_notes_with_drawn_sizes() {
    let mut session = ViewingSession::with_blog();
    let entries = session.result("index.get", json!({}))["entries"].clone();
    assert_eq!(
        ids_of(&entries),
        ["g-content", "t-users", "t-posts", "n-todo"]
    );
    let users = session.entry("t-users");
    assert_eq!(users["h"], json!(86.0));
    assert_eq!(users["keys_h"], json!(60.0));
    assert_eq!(session.entry("t-posts")["group_id"], json!("g-content"));
    let note = session.entry("n-todo");
    assert_eq!(note["name"], json!("Add tags"));
    assert_eq!(
        (note["x"].clone(), note["y"].clone()),
        (json!(50.0), json!(400.0))
    );
}

#[test]
fn view_set_adds_comment_lines_and_keeps_them_across_new() {
    let mut session = ViewingSession::with_blog();
    assert_eq!(
        session.result("view.set", json!({ "show_comments": true })),
        json!({})
    );
    assert_eq!(session.entry("t-users")["h"], json!(86.0 + 2.0 * 18.0));
    assert_eq!(session.entry("t-users")["keys_h"], json!(60.0 + 18.0));
    let render = session.result("render.get", json!({ "scope": "all", "detail": "compact" }));
    assert_eq!(rendered(&render["render"], "t-users")["h"], json!(122.0));

    session.result("new", json!({ "name": "Other", "dialect": "sqlite" }));
    session.apply(json!([
        { "op": "table.add", "table": { "id": "t-notes", "name": "notes", "comment": "Kept",
          "columns": [{ "id": "c-notes-id", "name": "id" }] } },
    ]));
    assert_eq!(session.entry("t-notes")["h"], json!(34.0 + 26.0 + 18.0));

    let error = session.error("view.set", json!({ "show_comments": "yes" }));
    assert_eq!(error["code"], json!("invalid_request"));
    assert_eq!(
        error["message"],
        json!("view.set needs show_comments, true or false")
    );
}

#[test]
fn object_get_returns_tables_relationships_groups_and_notes_only() {
    let mut session = ViewingSession::with_blog();
    let table = session.result("object.get", json!({ "id": "t-users" }));
    assert_eq!(table["object"]["kind"], json!("table"));
    assert_eq!(
        table["object"]["table"]["columns"][1]["comment"],
        json!("Where we write")
    );
    for (id, kind) in [
        ("r-user-posts", "relationship"),
        ("g-content", "group"),
        ("n-todo", "note"),
    ] {
        let found = session.result("object.get", json!({ "id": id }));
        assert_eq!(found["object"]["kind"], json!(kind));
        assert_eq!(found["object"][kind]["id"], json!(id));
    }
    let column = session.error("object.get", json!({ "id": "c-users-id" }));
    assert_eq!(column["code"], json!("not_found"));
    assert_eq!(column["details"], json!({ "id": "c-users-id" }));
    let number = session.error("object.get", json!({ "id": 7 }));
    assert_eq!(
        number["message"],
        json!("No table, relationship, group or note has id 7")
    );
    let missing = session.error("object.get", json!({}));
    assert_eq!(
        missing["message"],
        json!("No table, relationship, group or note has id undefined")
    );
}

#[test]
fn enums_get_lists_named_enums_with_their_column_counts() {
    let mut session = ViewingSession::with_blog();
    let enums = session.result("enums.get", json!({}));
    assert_eq!(
        enums,
        json!({ "enums": [{
            "id": "e-status", "schema_id": null, "name": "post_status",
            "values": [{ "name": "draft", "comment": "" }, { "name": "published", "comment": "" }],
            "comment": "", "column_count": 1,
        }] })
    );
}

#[test]
fn render_get_renders_a_scope_at_each_detail_without_stubs() {
    let mut session = ViewingSession::with_blog();
    let all = session.result("render.get", json!({ "scope": "all", "detail": "full" }));
    let kinds: Vec<&str> = all["render"]
        .as_array()
        .map(|items| {
            items
                .iter()
                .filter_map(|item| item["kind"].as_str())
                .collect()
        })
        .unwrap_or_default();
    assert_eq!(kinds, ["group", "table", "table", "note", "relationship"]);
    let posts = rendered(&all["render"], "t-posts");
    assert_eq!(posts["relationship_count"], json!(1));
    assert_eq!(posts["columns"][1]["foreign_key"], json!(true));
    assert_eq!(posts["columns"][2]["type"], json!("post_status"));
    assert_eq!(
        posts["columns"][2]["enum_values"],
        json!(["draft", "published"])
    );
    assert_eq!(posts["columns"][0]["enum_values"], Value::Null);
    assert!(posts.get("stub").is_none(), "only stubs carry the stub key");
    let line = rendered(&all["render"], "r-user-posts");
    assert_eq!(
        (line["from"].clone(), line["to"].clone()),
        (
            json!({ "table_id": "t-posts", "column_id": "c-posts-user" }),
            json!({ "table_id": "t-users", "column_id": "c-users-id" })
        )
    );
    assert_eq!(
        (
            line["bend"].clone(),
            line["route"].clone(),
            line["flow_reversed"].clone()
        ),
        (Value::Null, Value::Null, json!(false))
    );

    let keys = session.result(
        "render.get",
        json!({ "scope": { "ids": ["t-posts"] }, "detail": "keys" }),
    );
    assert_eq!(keys["render"].as_array().map(Vec::len), Some(1));
    assert_eq!(
        ids_of(&keys["render"][0]["columns"]),
        ["c-posts-id", "c-posts-user"]
    );
    let compact = session.result(
        "render.get",
        json!({ "scope": { "ids": ["t-users", "t-posts"] }, "detail": "compact" }),
    );
    assert_eq!(
        ids_of(&compact["render"]),
        ["t-users", "t-posts", "r-user-posts"]
    );
    assert_eq!(
        rendered(&compact["render"], "t-users")["columns"],
        json!([])
    );
}

#[test]
fn render_get_lists_every_index_at_full_with_generated_names() {
    let mut session = ViewingSession::with_blog();
    session.apply(json!([
        { "op": "index.add", "table_id": "t-users", "index": {
            "id": "i-users-email", "name": null, "kind": "unique", "method": null,
            "parts": [{ "column_id": "c-users-email", "order": "asc" }], "comment": "",
        } },
        { "op": "index.add", "table_id": "t-posts", "index": {
            "id": "i-posts-user", "name": null, "kind": "index", "method": null,
            "parts": [{ "column_id": "c-posts-user", "order": "asc" }], "comment": "",
        } },
    ]));
    let render = session.result("render.get", json!({ "scope": "all", "detail": "full" }));
    assert_eq!(
        rendered(&render["render"], "t-users")["indexes"],
        json!([{ "id": "i-users-email", "name": "users_email_unique", "kind": "unique" }])
    );
    let posts = rendered(&render["render"], "t-posts");
    assert_eq!(posts["columns"][1]["indexed"], json!(true));
    assert_eq!(posts["columns"][0]["indexed"], json!(false));
    let keys = session.result("render.get", json!({ "scope": "all", "detail": "keys" }));
    assert_eq!(rendered(&keys["render"], "t-users")["indexes"], json!([]));
}

#[test]
fn render_get_refuses_unknown_ids_scopes_and_details() {
    let mut session = ViewingSession::with_blog();
    let missing = session.error(
        "render.get",
        json!({ "scope": { "ids": ["t-users", "t-missing"] }, "detail": "full" }),
    );
    assert_eq!(missing["code"], json!("not_found"));
    assert_eq!(missing["message"], json!("Object t-missing does not exist"));
    assert_eq!(missing["details"], json!({ "id": "t-missing" }));
    let scope = session.error("render.get", json!({ "scope": "some", "detail": "full" }));
    assert_eq!(scope["message"], json!(r#"scope must be "all" or { ids }"#));
    let detail = session.error("render.get", json!({ "scope": "all", "detail": "huge" }));
    assert_eq!(
        detail["message"],
        json!("detail must be one of full, keys, compact")
    );
}

#[test]
fn viewing_requests_need_a_document_except_view_set() {
    let mut session = ViewingSession {
        core: Core::new("9.9.9"),
        environment: FixedEnvironment::new(),
        next_request_id: 1,
    };
    for request_type in ["index.get", "object.get", "enums.get", "render.get"] {
        let error = session.error(request_type, json!({ "id": "t-users", "scope": "all" }));
        assert_eq!(error["code"], json!("no_document"), "{request_type}");
    }
    session.result("view.set", json!({ "show_comments": false }));
}

#[test]
fn rendering_with_stubs_brings_far_tables_as_compact_stubs() {
    let mut session = ViewingSession::with_blog();
    let state = session.core.state_for_tests();
    let document = &state.open.as_ref().expect("a document").diagram;
    let context = RenderContext::new(document, state.view);
    let render = render_objects(&context, &HashSet::from(["t-users"]), Detail::Full, true);
    let render = serde_json::to_value(render).expect("render data");
    assert_eq!(ids_of(&render), ["t-users", "t-posts", "r-user-posts"]);
    let stub = rendered(&render, "t-posts");
    assert_eq!(stub["stub"], json!(true));
    assert_eq!(stub["columns"], json!([]));
    assert_eq!(stub["group_id"], json!("g-content"));
}

/// A rectangle around users (0, 0) only; posts is at 600, 0.
fn users_only() -> Value {
    json!({ "x": -10, "y": -10, "w": 300, "h": 200 })
}

#[test]
fn viewport_set_renders_the_rectangle_with_relationships_and_stubs() {
    let mut session = ViewingSession::with_blog();
    let render = session.result(
        "viewport.set",
        json!({ "rect": users_only(), "zoom": 1, "detail": "full" }),
    )["render"]
        .clone();
    assert_eq!(ids_of(&render), ["t-users", "t-posts", "r-user-posts"]);
    assert_eq!(rendered(&render, "t-users").get("stub"), None);
    assert_eq!(rendered(&render, "t-posts")["stub"], json!(true));
    assert_eq!(rendered(&render, "t-posts")["group_id"], json!("g-content"));
    let everything = session.result(
        "viewport.set",
        json!({ "rect": { "x": -100, "y": -100, "w": 2000, "h": 1000 }, "zoom": 0.4, "detail": "keys" }),
    )["render"]
        .clone();
    assert_eq!(
        ids_of(&everything),
        ["g-content", "t-users", "t-posts", "n-todo", "r-user-posts"]
    );
    assert_eq!(rendered(&everything, "t-posts").get("stub"), None);
}

/// A rectangle between users (0, 0, 240 wide) and posts (600, 0), on their line only.
fn between_users_and_posts() -> Value {
    json!({ "x": 350, "y": 20, "w": 100, "h": 20 })
}

// AC: CV-03.3
#[test]
fn viewport_set_sends_a_line_crossing_the_rectangle_with_both_tables_as_stubs() {
    let mut session = ViewingSession::with_blog();
    let render = session.result(
        "viewport.set",
        json!({ "rect": between_users_and_posts(), "zoom": 2, "detail": "full" }),
    )["render"]
        .clone();
    assert_eq!(ids_of(&render), ["t-posts", "t-users", "r-user-posts"]);
    assert_eq!(rendered(&render, "t-posts")["stub"], json!(true));
    assert_eq!(rendered(&render, "t-users")["stub"], json!(true));
    // Below both tables, out of the line's reach: nothing.
    let below = json!({ "x": 350, "y": 400, "w": 100, "h": 20 });
    let empty = session.result(
        "viewport.set",
        json!({ "rect": below, "zoom": 2, "detail": "full" }),
    )["render"]
        .clone();
    assert_eq!(empty, json!([]));
    // A bend 400 down takes the line there: the change reaches the subscribed view at once, and
    // the next answer for that rectangle has it too.
    let bent = session.upserted_after(
        json!([{ "op": "layout.bend", "id": "r-user-posts", "bend": { "dx": 0, "dy": 400 } }]),
    );
    assert_eq!(ids_of(&bent), ["t-posts", "t-users", "r-user-posts"]);
    assert_eq!(
        rendered(&bent, "r-user-posts")["bend"],
        json!({ "dx": 0.0, "dy": 400.0 })
    );
    let bent_render = session.result(
        "viewport.set",
        json!({ "rect": below, "zoom": 2, "detail": "full" }),
    )["render"]
        .clone();
    assert_eq!(ids_of(&bent_render), ["t-posts", "t-users", "r-user-posts"]);
}

#[test]
fn changed_upserts_only_touched_objects_on_screen_at_the_subscribed_detail() {
    let mut session = ViewingSession::with_blog();
    let no_viewport = session.upserted_after(
        json!([{ "op": "table.update", "id": "t-users", "set": { "name": "people" } }]),
    );
    assert_eq!(no_viewport, json!([]));
    session.result(
        "viewport.set",
        json!({ "rect": users_only(), "zoom": 0.1, "detail": "compact" }),
    );
    let on_screen = session.upserted_after(
        json!([{ "op": "table.update", "id": "t-users", "set": { "name": "accounts" } }]),
    );
    assert_eq!(ids_of(&on_screen), ["t-users", "t-posts", "r-user-posts"]);
    assert_eq!(rendered(&on_screen, "t-users")["name"], json!("accounts"));
    assert_eq!(rendered(&on_screen, "t-users")["columns"], json!([]));
    let off_screen = session.upserted_after(
        json!([{ "op": "table.update", "id": "t-posts", "set": { "name": "articles" } }]),
    );
    assert_eq!(off_screen, json!([]));
    let bent = session.upserted_after(
        json!([{ "op": "layout.bend", "id": "r-user-posts", "bend": { "dx": 12, "dy": 36 } }]),
    );
    assert_eq!(ids_of(&bent), ["t-users", "t-posts", "r-user-posts"]);
    assert_eq!(
        rendered(&bent, "r-user-posts")["bend"],
        json!({ "dx": 12.0, "dy": 36.0 })
    );
    assert_eq!(rendered(&bent, "t-posts")["stub"], json!(true));
}

#[test]
fn new_ends_the_viewport_subscription() {
    let mut session = ViewingSession::with_blog();
    session.result(
        "viewport.set",
        json!({ "rect": users_only(), "zoom": 1, "detail": "full" }),
    );
    session.result("new", json!({ "name": "Next", "dialect": "postgresql" }));
    let upserted = session.upserted_after(json!([{ "op": "table.add", "table": {
        "id": "t-tags", "name": "tags", "columns": [] } }]));
    assert_eq!(upserted, json!([]));
}

#[test]
fn viewport_set_refuses_bad_rectangles_zooms_and_details() {
    let mut session = ViewingSession::with_blog();
    let rect_message = "rect needs finite x, y and a width and height of 0 or more";
    for rect in [
        json!({ "x": 0, "y": 0, "w": -1, "h": 1 }),
        json!({ "x": 0, "y": 0, "w": 1 }),
        json!({ "x": "0", "y": 0, "w": 1, "h": 1 }),
        json!([0, 0, 1, 1]),
        Value::Null,
    ] {
        let error = session.error(
            "viewport.set",
            json!({ "rect": rect, "zoom": 1, "detail": "full" }),
        );
        assert_eq!(error["code"], json!("invalid_request"));
        assert_eq!(error["message"], json!(rect_message), "{rect}");
    }
    let bad_detail = session.error(
        "viewport.set",
        json!({ "rect": users_only(), "zoom": 1, "detail": "huge" }),
    );
    assert_eq!(
        bad_detail["message"],
        json!("detail must be one of full, keys, compact")
    );
    for zoom in [json!(0), json!(-1), json!("1"), Value::Null] {
        let error = session.error(
            "viewport.set",
            json!({ "rect": users_only(), "zoom": zoom, "detail": "full" }),
        );
        assert_eq!(
            error["message"],
            json!("zoom must be a number above 0"),
            "{zoom}"
        );
    }
}

#[test]
fn search_refuses_a_bad_query_limit_or_match() {
    let mut session = ViewingSession::with_blog();
    let message =
        "search needs a query, a limit of 0 or more and a match of fuzzy, contains or qualified";
    for payload in [
        json!({ "limit": 5 }),
        json!({ "query": "user", "limit": -1 }),
        json!({ "query": "user", "limit": 1.5 }),
        json!({ "query": "user", "limit": 5, "match": "exact" }),
        json!({ "query": "user", "limit": 5, "match": null }),
    ] {
        let error = session.error("search", payload.clone());
        assert_eq!(error["code"], json!("invalid_request"), "{payload}");
        assert_eq!(error["message"], json!(message), "{payload}");
    }
    let matches =
        session.result("search", json!({ "query": "user", "limit": 2.0 }))["matches"].clone();
    assert_eq!(ids_of(&matches), ["t-users", "c-posts-user"]);
}
