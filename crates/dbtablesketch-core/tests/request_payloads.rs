//! The typed request payloads and results (`protocol::request_types`, from which `ts-rs`
//! generates the protocol's request types, CR-03.13) against real messages: an example of every
//! request, each one sent to the core in an order it answers, with the payload read into its
//! payload type and the answer into its result type; and the `search` and `export` payloads of the
//! shared fixtures the conformance suite reads. A payload or answer with a field the types do not
//! know, or without one they require, fails to read, so the types cannot drift from what the core
//! reads and writes without a test failing.
//!
//! It needs the `import` and `file-exports` features: without them the import requests wait for a
//! parse, and the exports for a file, done outside the core, which this test cannot run.

#![cfg(all(feature = "import", feature = "file-exports"))]

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::model::Dialect;
use dbtablesketch_core::protocol::REQUEST_TYPES;
use dbtablesketch_core::protocol::request_types::{
    ApplyPayload, ApplyResult, CancelPayload, CatalogGetPayload, ClipboardCopyPayload,
    ClipboardCopyResult, DbmlEditPayload, DbmlEditResult, DbmlFormatPayload, DbmlFormatResult,
    DbmlGetResult, DbmlLocatePayload, DbmlLocateResult, DiagramSummaryResult, DiffPayload,
    DiffResult, Empty, EnumsGetResult, ExportPayload, ExportResult, HelloPayload, HelloResult,
    ImportApplyPayload, ImportApplyResult, ImportDiscardPayload, ImportParsePayload,
    ImportParseResult, IndexGetResult, LayoutAutoPayload, LayoutAutoResult, NewPayload, NewResult,
    ObjectGetPayload, ObjectGetResult, OpenPayload, OpenResult, PatchApplyPayload, RedoResult,
    RenderGetPayload, RenderGetResult, SchemasGetResult, SearchPayload, SearchResult,
    SerializePayload, SerializeResult, SqlFormatPayload, SqlFormatResult, StatsResult, UndoResult,
    ViewSetPayload, ViewportSetPayload, ViewportSetResult,
};
use dbtablesketch_core::type_catalog::type_catalog;
use dbtablesketch_core::validation::IssueList;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde::de::DeserializeOwned;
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
const USER_ID_COLUMN: &str = "01900000-0000-7000-8000-000000000011";
const USER_TOKEN_COLUMN: &str = "01900000-0000-7000-8000-000000000012";
const ORDER_ID_COLUMN: &str = "01900000-0000-7000-8000-000000000013";
const ORDER_USER_ID_COLUMN: &str = "01900000-0000-7000-8000-000000000014";
const ORDER_STATUS_COLUMN: &str = "01900000-0000-7000-8000-000000000015";
const STATUS_ENUM: &str = "01900000-0000-7000-8000-000000000021";
const ORDER_USER_RELATIONSHIP: &str = "01900000-0000-7000-8000-000000000031";
const BILLING_GROUP: &str = "01900000-0000-7000-8000-000000000041";
const TOTALS_NOTE: &str = "01900000-0000-7000-8000-000000000051";

/// The SQL `import.parse` and `open` read.
const IMPORT_SQL: &str = "CREATE TABLE invoices (id bigint PRIMARY KEY, users_id bigint);\n\
                          CREATE VIEW recent AS SELECT 1;\n";

/// Reads a payload or an answer into its type, failing with the value when it does not read.
fn read_as<Type: DeserializeOwned>(value: &Value, what: &str) {
    if let Err(error) = serde_json::from_value::<Type>(value.clone()) {
        panic!("{what} does not read as its type: {error}\n{value}");
    }
}

/// `catalog.get` answers a `TypeCatalog`, which the core only writes: its answer is the dialect's
/// catalog as the type writes it.
fn read_as_type_catalog(value: &Value, what: &str) {
    let dialect: Dialect =
        serde_json::from_value(value["dialect"].clone()).expect("a catalog names its dialect");
    let catalog = serde_json::to_value(type_catalog(dialect)).expect("a catalog writes");
    assert_eq!(value, &catalog, "{what} is the dialect's TypeCatalog");
}

/// Reads a value as one request's payload or result type.
type Reader = fn(&Value, &str);

/// The payload and result types of a request (`RequestMap` in `requests.ts`).
fn request_readers(request_type: &str) -> (Reader, Reader) {
    match request_type {
        "hello" => (read_as::<HelloPayload>, read_as::<HelloResult>),
        "new" => (read_as::<NewPayload>, read_as::<NewResult>),
        "open" => (read_as::<OpenPayload>, read_as::<OpenResult>),
        "close" => (read_as::<Empty>, read_as::<Empty>),
        "serialize" => (read_as::<SerializePayload>, read_as::<SerializeResult>),
        "stats" => (read_as::<Empty>, read_as::<StatsResult>),
        "diagram.summary" => (read_as::<Empty>, read_as::<DiagramSummaryResult>),
        "cancel" => (read_as::<CancelPayload>, read_as::<Empty>),
        "apply" => (read_as::<ApplyPayload>, read_as::<ApplyResult>),
        "patch.apply" => (read_as::<PatchApplyPayload>, read_as::<ApplyResult>),
        "undo" => (read_as::<Empty>, read_as::<UndoResult>),
        "redo" => (read_as::<Empty>, read_as::<RedoResult>),
        "index.get" => (read_as::<Empty>, read_as::<IndexGetResult>),
        "viewport.set" => (read_as::<ViewportSetPayload>, read_as::<ViewportSetResult>),
        "object.get" => (read_as::<ObjectGetPayload>, read_as::<ObjectGetResult>),
        "enums.get" => (read_as::<Empty>, read_as::<EnumsGetResult>),
        "schemas.get" => (read_as::<Empty>, read_as::<SchemasGetResult>),
        "render.get" => (read_as::<RenderGetPayload>, read_as::<RenderGetResult>),
        "view.set" => (read_as::<ViewSetPayload>, read_as::<Empty>),
        "search" => (read_as::<SearchPayload>, read_as::<SearchResult>),
        "import.parse" => (read_as::<ImportParsePayload>, read_as::<ImportParseResult>),
        "import.apply" => (read_as::<ImportApplyPayload>, read_as::<ImportApplyResult>),
        "import.discard" => (read_as::<ImportDiscardPayload>, read_as::<Empty>),
        "export" => (read_as::<ExportPayload>, read_as::<ExportResult>),
        "catalog.get" => (read_as::<CatalogGetPayload>, read_as_type_catalog),
        "layout.auto" => (read_as::<LayoutAutoPayload>, read_as::<LayoutAutoResult>),
        "validate" => (read_as::<Empty>, read_as::<IssueList>),
        "clipboard.copy" => (
            read_as::<ClipboardCopyPayload>,
            read_as::<ClipboardCopyResult>,
        ),
        "diff" => (read_as::<DiffPayload>, read_as::<DiffResult>),
        "sql.format" => (read_as::<SqlFormatPayload>, read_as::<SqlFormatResult>),
        "dbml.get" => (read_as::<Empty>, read_as::<DbmlGetResult>),
        "dbml.edit" => (read_as::<DbmlEditPayload>, read_as::<DbmlEditResult>),
        "dbml.close" => (read_as::<Empty>, read_as::<Empty>),
        "dbml.format" => (read_as::<DbmlFormatPayload>, read_as::<DbmlFormatResult>),
        "dbml.locate" => (read_as::<DbmlLocatePayload>, read_as::<DbmlLocateResult>),
        other => panic!("no types for request {other}"),
    }
}

/// The core with its environment, sending typed examples and keeping the answers.
struct Session {
    core: Core,
    environment: CountingEnvironment,
    next_request_id: u64,
    sent_request_types: BTreeSet<String>,
}

impl Session {
    fn new() -> Self {
        Session {
            core: Core::new("0.0.0"),
            environment: CountingEnvironment { milliseconds: 0 },
            next_request_id: 1,
            sent_request_types: BTreeSet::new(),
        }
    }

    /// Sends a request whose payload reads as its type and returns every message up to its
    /// response, running a started job (an import) to its end.
    fn send(&mut self, request_type: &str, payload: Value) -> Vec<Value> {
        let (read_payload, _) = request_readers(request_type);
        read_payload(&payload, &format!("the {request_type} payload"));
        self.sent_request_types.insert(request_type.to_string());
        let messages = self.start(request_type, payload);
        let request_id = messages
            .last()
            .and_then(|message| message.get("id"))
            .cloned();
        if request_id.is_some() {
            return messages;
        }
        let mut messages = messages;
        while self.core.has_pending_work() {
            let outgoing = self.core.run_pending_work(&mut self.environment);
            let answered = outgoing.iter().any(|message| message.get("ok").is_some());
            messages.extend(outgoing);
            if answered {
                break;
            }
        }
        messages
    }

    /// Sends a request and returns what the core answers at once (only a `progress` event when
    /// the request starts a job).
    fn start(&mut self, request_type: &str, payload: Value) -> Vec<Value> {
        let request_id = self.next_request_id;
        self.next_request_id += 1;
        let request = json!({ "v": 1, "id": request_id, "type": request_type, "payload": payload });
        self.core.handle_message(&request, &mut self.environment)
    }

    /// Sends a request that succeeds and returns its result, read as its result type.
    fn call(&mut self, request_type: &str, payload: Value) -> Value {
        let messages = self.send(request_type, payload);
        let response = messages.last().expect("a response").clone();
        assert_eq!(
            response["ok"],
            json!(true),
            "{request_type} succeeds: {response}"
        );
        let (_, read_result) = request_readers(request_type);
        read_result(&response["result"], &format!("the {request_type} answer"));
        response["result"].clone()
    }
}

fn bigint() -> Value {
    json!({ "name": "bigint", "params": [], "array_dims": 0 })
}

/// A diagram with two tables, a relationship, an enum used by a column, a group and a note.
fn building_operations() -> Vec<Value> {
    vec![
        json!({
            "op": "enum.add",
            "enum": {
                "id": STATUS_ENUM,
                "schema_id": null,
                "name": "status",
                "values": [{ "name": "new", "comment": "" }, { "name": "paid", "comment": "" }],
                "comment": "",
            },
        }),
        json!({
            "op": "table.add",
            "table": {
                "id": USERS_TABLE,
                "name": "users",
                "comment": "People",
                "columns": [
                    { "id": USER_ID_COLUMN, "name": "id", "type": bigint(), "primary_key": true },
                    {
                        "id": USER_TOKEN_COLUMN,
                        "name": "token",
                        "type": { "name": "uuid", "params": [], "array_dims": 0 },
                        "comment": "Sign in",
                    },
                ],
            },
            "position": { "x": 0, "y": 0 },
        }),
        json!({
            "op": "table.add",
            "table": {
                "id": ORDERS_TABLE,
                "name": "orders",
                "columns": [
                    { "id": ORDER_ID_COLUMN, "name": "id", "type": bigint(), "primary_key": true },
                    { "id": ORDER_USER_ID_COLUMN, "name": "user_id", "type": bigint() },
                    {
                        "id": ORDER_STATUS_COLUMN,
                        "name": "status",
                        "type": { "enum_id": STATUS_ENUM, "array_dims": 0 },
                    },
                ],
            },
            "position": { "x": 2000, "y": 0 },
        }),
        json!({
            "op": "relationship.add",
            "relationship": {
                "id": ORDER_USER_RELATIONSHIP,
                "kind": "many_to_one",
                "from": { "table_id": ORDERS_TABLE, "column_ids": [ORDER_USER_ID_COLUMN] },
                "to": { "table_id": USERS_TABLE, "column_ids": [USER_ID_COLUMN] },
            },
        }),
        json!({ "op": "group.add", "group": { "id": BILLING_GROUP, "name": "Billing" }, "member_ids": [ORDERS_TABLE] }),
        json!({
            "op": "note.add",
            "note": { "id": TOTALS_NOTE, "content": "Check totals" },
            "position": { "x": 0, "y": 600 },
        }),
    ]
}

fn sql_bytes() -> Value {
    json!({ "$bytes": IMPORT_SQL.as_bytes() })
}

/// The `progress` event's job id among a request's first messages.
fn started_job_id(messages: &[Value]) -> Value {
    messages
        .iter()
        .find(|message| message["event"] == json!("progress"))
        .map(|message| message["payload"]["job_id"].clone())
        .expect("the request starts a job")
}

// AC: CR-03.13
#[test]
fn every_request_payload_and_answer_reads_as_its_type() {
    let mut session = Session::new();
    session.call("hello", json!({ "client_version": "test" }));
    session.call(
        "new",
        json!({ "name": "Shop", "dialect": "postgresql", "settings": { "comments_collapsed": true } }),
    );

    // Editing and history.
    session.call(
        "apply",
        json!({ "label": "Build", "merge_key": null, "ops": building_operations() }),
    );
    session.call(
        "apply",
        json!({
            "label": "Rename",
            "merge_key": "rename",
            "ops": [{ "op": "table.update", "id": USERS_TABLE, "set": { "name": "people" } }],
        }),
    );
    session.call("undo", json!({}));
    session.call("redo", json!({}));

    // Viewing.
    session.call("view.set", json!({ "show_comments": true }));
    let index = session.call("index.get", json!({}));
    assert_eq!(index["entries"].as_array().map(Vec::len), Some(4));
    session.call(
        "viewport.set",
        json!({ "rect": { "x": -100, "y": -100, "w": 4000, "h": 2000 }, "zoom": 1, "detail": "full" }),
    );
    // Only the orders table in view: users is drawn as the relationship's far end, a stub.
    let stub_view = session.call(
        "viewport.set",
        json!({ "rect": { "x": 1900, "y": -100, "w": 600, "h": 400 }, "zoom": 0.5, "detail": "keys" }),
    );
    assert!(
        stub_view["render"]
            .as_array()
            .expect("a render list")
            .iter()
            .any(|render| render["stub"] == json!(true)),
        "a stub table is drawn: {stub_view}"
    );
    for id in [
        USERS_TABLE,
        ORDER_USER_RELATIONSHIP,
        BILLING_GROUP,
        TOTALS_NOTE,
    ] {
        session.call("object.get", json!({ "id": id }));
    }
    let enums = session.call("enums.get", json!({}));
    assert_eq!(enums["enums"][0]["column_count"], json!(1));
    session.call("schemas.get", json!({}));
    session.call("render.get", json!({ "scope": "all", "detail": "compact" }));
    session.call(
        "render.get",
        json!({ "scope": { "ids": [USERS_TABLE, ORDER_USER_RELATIONSHIP] }, "detail": "full" }),
    );
    session.call("search", json!({ "query": "user", "limit": 10 }));
    session.call(
        "search",
        json!({ "query": "orders.st", "limit": 5, "match": "qualified" }),
    );
    session.call(
        "search",
        json!({ "query": "TOK", "limit": 5, "match": "contains" }),
    );

    // Catalog and tools.
    session.call("catalog.get", json!({ "dialect": "mysql" }));
    session.call("validate", json!({}));
    session.call(
        "clipboard.copy",
        json!({ "ids": [USERS_TABLE, ORDERS_TABLE] }),
    );
    session.call(
        "layout.auto",
        json!({ "scope": "all", "label": "Reset all positions", "snap_step": 20 }),
    );
    session.call(
        "layout.auto",
        json!({ "scope": "all", "label": "Reset all positions", "snap_step": null }),
    );
    session.call(
        "layout.auto",
        json!({ "scope": "all", "label": "Reset all positions" }),
    );

    // A link with changes, on a diagram without objects; the session's own is opened again after.
    let saved = session.call("serialize", json!({ "format": "dbtablesketch" }));
    session.call("new", json!({ "name": "Link", "dialect": "mysql" }));
    session.call(
        "patch.apply",
        json!({
            "ops": [{ "op": "table.add", "table": { "id": "users", "name": "users" } }],
            "label": "Open a link",
            "snap_step": 12,
        }),
    );
    session.call("open", json!({ "bytes": saved["bytes"] }));

    // Import: a parse cancelled while it runs, a parse discarded, a parse applied.
    let started = session.start(
        "import.parse",
        json!({ "bytes": sql_bytes(), "format": "sql" }),
    );
    read_as::<ImportParsePayload>(
        &json!({ "bytes": sql_bytes(), "format": "sql" }),
        "the import.parse payload",
    );
    session.call("cancel", json!({ "job_id": started_job_id(&started) }));
    let cancelled = session.core.run_pending_work(&mut session.environment);
    assert_eq!(
        cancelled.last().expect("the cancelled answer")["error"]["code"],
        json!("cancelled")
    );
    let discarded = session.call("import.parse", json!({ "bytes": sql_bytes() }));
    session.call(
        "import.discard",
        json!({ "import_id": discarded["import_id"] }),
    );
    let parsed = session.call(
        "import.parse",
        json!({ "bytes": sql_bytes(), "format": "sql", "dialect": "postgresql" }),
    );
    assert!(
        !parsed["skipped"]
            .as_array()
            .expect("a skipped list")
            .is_empty(),
        "the view is skipped: {parsed}"
    );
    session.call(
        "import.apply",
        json!({ "import_id": parsed["import_id"], "on_conflict": "keep_both", "position": { "x": 0, "y": 1200 } }),
    );
    let parsed_again = session.call("import.parse", json!({ "bytes": sql_bytes() }));
    session.call(
        "import.apply",
        json!({ "import_id": parsed_again["import_id"], "on_conflict": "override" }),
    );

    // A dialect change that leaves a column without an exact match (uuid in MySQL).
    let changed = session.call(
        "apply",
        json!({
            "label": "Change dialect",
            "merge_key": null,
            "ops": [{ "op": "dialect.change", "dialect": "mysql" }],
        }),
    );
    assert!(
        changed["dialect_change"]["columns_without_exact_match"]
            .as_array()
            .is_some_and(|columns| !columns.is_empty()),
        "a column has no exact match: {changed}"
    );

    // Export.
    for format in ["sql", "dbml", "json"] {
        session.call(
            "export",
            json!({ "format": format, "scope": "all", "options": {} }),
        );
    }
    session.call(
        "export",
        json!({ "format": "sql", "scope": { "ids": [USERS_TABLE] }, "options": {} }),
    );

    // Session.
    session.call("stats", json!({}));
    session.call("diagram.summary", json!({}));
    let saved = session.call(
        "serialize",
        json!({ "format": "dbtablesketch", "mark_saved": false }),
    );
    session.call("serialize", json!({ "format": "dbtablesketch" }));
    session.call(
        "diff",
        json!({ "base": saved["bytes"], "other": saved["bytes"] }),
    );
    session.call(
        "sql.format",
        json!({ "text": "select 1", "dialect": "postgresql" }),
    );
    session.call(
        "sql.format",
        json!({
            "text": "select a from t where b = 1 and c = 2",
            "dialect": "mysql",
            "options": {
                "indent": "tab",
                "style": "tabular",
                "keyword_case": "upper",
                "type_case": "lower",
                "function_case": "as_written",
                "identifier_case": "as_written",
                "logical_operators": "before",
                "width": 80,
                "blank_lines": 2,
                "spaces_around_operators": false,
                "semicolon": "own_line",
            },
        }),
    );
    session.call("open", json!({ "bytes": saved["bytes"] }));
    session.call(
        "open",
        json!({ "bytes": sql_bytes(), "format": "sql", "name": "Invoices" }),
    );

    // Code mode.
    let code = session.call("dbml.get", json!({}));
    let edited = session.call(
        "dbml.edit",
        json!({
            "changes": [{ "from": 0, "to": 0, "insert": "Table a {\n  id int\n}\n" }],
            "editor_revision": code["text_revision"],
            "snap_step": 20,
        }),
    );
    session.call(
        "dbml.format",
        json!({ "editor_revision": edited["text_revision"] }),
    );
    let located = session.call(
        "dbml.locate",
        json!({ "position": { "at": 8, "editor_revision": edited["text_revision"] } }),
    );
    session.call(
        "dbml.locate",
        json!({ "table": located["block"]["object"]["id"] }),
    );
    session.call(
        "dbml.edit",
        json!({
            "changes": [{ "from": 0, "to": 5, "insert": "Tabel" }],
            "editor_revision": edited["text_revision"],
        }),
    );
    session.call("dbml.close", json!({}));
    session.call("close", json!({}));

    let every_request: BTreeSet<String> =
        REQUEST_TYPES.iter().map(|name| name.to_string()).collect();
    assert_eq!(
        session.sent_request_types, every_request,
        "every request has an example"
    );
}

/// The shared fixtures of a folder in `packages/core-protocol/fixtures` whose names end with
/// `ending`, in name order.
fn fixture_files(folder: &str, ending: &str) -> Vec<PathBuf> {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join("packages/core-protocol/fixtures")
        .join(folder);
    let mut paths: Vec<PathBuf> = fs::read_dir(&folder)
        .expect("the fixtures can be listed")
        .map(|entry| entry.expect("a fixture folder entry").path())
        .filter(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.ends_with(ending))
        })
        .collect();
    paths.sort();
    paths
}

fn read_fixture(path: &Path) -> Value {
    let text = fs::read_to_string(path).expect("a fixture can be read");
    serde_json::from_str(&text).expect("a fixture is JSON")
}

// AC: CR-03.13
#[test]
fn the_search_and_export_payloads_of_the_shared_fixtures_read_as_their_types() {
    let mut case_count = 0;
    for path in fixture_files("search", ".search.json") {
        for case in read_fixture(&path).as_array().expect("a list of queries") {
            let mut payload = case.clone();
            let expected = payload
                .as_object_mut()
                .and_then(|fields| fields.remove("expected"))
                .expect("each query has expected matches");
            read_as::<SearchPayload>(&payload, "a shared search payload");
            read_as::<SearchResult>(&json!({ "matches": expected }), "a shared search answer");
            case_count += 1;
        }
    }
    for path in fixture_files("export", ".json") {
        for case in read_fixture(&path).as_array().expect("a list of exports") {
            let payload = json!({
                "format": case["format"],
                "scope": case["scope"],
                "options": case["options"],
            });
            read_as::<ExportPayload>(&payload, "a shared export payload");
            case_count += 1;
        }
    }
    assert!(case_count > 0, "the fixtures hold payloads");
}

// AC: CR-03.13
#[test]
fn a_payload_or_answer_the_types_do_not_describe_is_refused() {
    let refused = [
        (
            serde_json::from_value::<HelloPayload>(
                json!({ "client_version": "1", "client": "web" }),
            )
            .is_err(),
            "an unknown field",
        ),
        (
            serde_json::from_value::<NewPayload>(json!({ "name": "Shop" })).is_err(),
            "a missing field",
        ),
        (
            serde_json::from_value::<OpenPayload>(json!({ "bytes": "SGk=" })).is_err(),
            "bytes that are not the marker",
        ),
        (
            serde_json::from_value::<ApplyPayload>(json!({ "label": "Build", "ops": [] }))
                .is_err(),
            "a left out field that may only be null",
        ),
        (
            serde_json::from_value::<SearchPayload>(
                json!({ "query": "a", "limit": 1, "match": "exact" }),
            )
            .is_err(),
            "an unknown match rule",
        ),
        (
            serde_json::from_value::<Empty>(json!({ "extra": 1 })).is_err(),
            "a field in an empty payload",
        ),
        (
            serde_json::from_value::<ObjectGetResult>(
                json!({ "object": { "kind": "index", "index": {} } }),
            )
            .is_err(),
            "an unknown object kind",
        ),
        (
            serde_json::from_value::<ImportParseResult>(json!({
                "import_id": "i",
                "format": "sql",
                "dialect": "mysql",
                "stats": { "tables": 0, "columns": 0, "relationships": 0, "indexes": 0, "groups": 0, "notes": 0 },
                "warnings": [{ "message": "no line" }],
                "skipped": [],
                "conflicts": [],
                "conflicting_groups": [],
                "conflicting_enums": [],
            }))
            .is_err(),
            "a warning without its line",
        ),
    ];
    for (is_refused, what) in refused {
        assert!(is_refused, "{what} is refused");
    }
}
