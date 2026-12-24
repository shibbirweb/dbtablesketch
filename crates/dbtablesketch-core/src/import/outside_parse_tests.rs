//! A core without the import parsers (`core.wasm`): `import.parse` and `open` of SQL start a
//! job that waits for the parse done outside, hands out one parse request, and turns the steps
//! the host delivers into the same `progress` events and answers as a parse in process.

use serde_json::{Value, json};

use super::{ImportWarning, ParsedImport, SkippedStatement};
use crate::Core;
use crate::core::tests::FixedEnvironment;
use crate::file_format::read_document;
use crate::model::Dialect;
use crate::protocol::{CoreFailure, ErrorCode};

/// A core with a PostgreSQL diagram holding a `users` table.
struct WaitingSession {
    core: Core,
    environment: FixedEnvironment,
    next_request_id: u64,
}

impl WaitingSession {
    fn new() -> Self {
        let mut session = Self {
            core: Core::new("9.9.9"),
            environment: FixedEnvironment::new(),
            next_request_id: 1,
        };
        session.send("new", json!({ "name": "Shop", "dialect": "postgresql" }));
        session.send(
            "apply",
            json!({ "label": "Edit", "merge_key": null, "ops": [
                { "op": "table.add", "table": { "id": "t-users", "name": "users", "columns": [
                    { "id": "c-users-id", "name": "id", "primary_key": true },
                ] }, "position": { "x": 0, "y": 40 } },
            ] }),
        );
        session
    }

    fn send(&mut self, request_type: &str, payload: Value) -> Vec<Value> {
        let request = json!({
            "v": 1, "id": self.next_request_id, "type": request_type, "payload": payload,
        });
        self.next_request_id += 1;
        self.core.handle_message(&request, &mut self.environment)
    }

    /// Runs every slice that has work and returns what they sent.
    fn run_pending_work(&mut self) -> Vec<Value> {
        let mut messages = Vec::new();
        while self.core.has_pending_work() {
            messages.extend(self.core.run_pending_work(&mut self.environment));
        }
        messages
    }

    /// Starts `import.parse` of SQL text and returns its one parse request.
    fn start_sql_parse(&mut self) -> Value {
        let started = self.send(
            "import.parse",
            json!({ "bytes": sql_bytes(), "format": "sql", "dialect": "postgresql" }),
        );
        assert_eq!(progress_of(&started), [(0, 1)]);
        let mut requests = self.core.take_import_parse_requests();
        assert_eq!(requests.len(), 1, "one parse request");
        requests.remove(0)
    }

    fn table_names(&mut self) -> Vec<String> {
        let open = self
            .core
            .state_for_tests()
            .open
            .as_ref()
            .expect("a document");
        open.diagram
            .schema
            .tables
            .iter()
            .map(|table| table.name.clone())
            .collect()
    }
}

fn sql_bytes() -> Value {
    json!({ "$bytes": "CREATE TABLE users (id integer);".as_bytes() })
}

/// What `import.wasm` would give back for the blog fixture (`users` and `posts`), with its log
/// out of line order, as the importer finds it.
fn parsed_blog() -> ParsedImport {
    let read = read_document(include_bytes!(
        "../../../../packages/file-format/fixtures/valid/blog.dbts.json"
    ))
    .expect("the blog fixture reads");
    ParsedImport {
        format: "sql".to_string(),
        dialect: Dialect::Postgresql,
        schema: read.diagram.schema,
        layout: read.diagram.layout,
        warnings: vec![
            ImportWarning {
                line: Some(9),
                message: "Later".to_string(),
            },
            ImportWarning {
                line: Some(2),
                message: "Earlier".to_string(),
            },
        ],
        skipped: vec![SkippedStatement {
            line: Some(4),
            statement: "CREATE VIEW titles".to_string(),
        }],
        outside_foreign_keys: Vec::new(),
        dbml_text: None,
    }
}

fn parsed_blog_json() -> Value {
    serde_json::to_value(parsed_blog()).expect("a parsed import serializes")
}

fn progress_of(messages: &[Value]) -> Vec<(u64, u64)> {
    messages
        .iter()
        .filter(|message| message["event"] == json!("progress"))
        .map(|message| {
            let payload = &message["payload"];
            (
                payload["done"].as_u64().unwrap_or_default(),
                payload["total"].as_u64().unwrap_or_default(),
            )
        })
        .collect()
}

fn response_in(messages: &[Value]) -> &Value {
    messages
        .iter()
        .find(|message| message.get("ok").is_some())
        .expect("a response")
}

fn job_id_of(parse_request: &Value) -> String {
    parse_request["job_id"]
        .as_str()
        .expect("a job id")
        .to_string()
}

#[test]
fn import_parse_hands_out_one_parse_request_and_waits_without_pending_work() {
    let mut session = WaitingSession::new();
    let parse_request = session.start_sql_parse();
    assert_eq!(parse_request["format"], json!("sql"));
    assert_eq!(parse_request["dialect"], json!("postgresql"));
    assert_eq!(parse_request["diagram_dialect"], json!("postgresql"));
    assert_eq!(parse_request["request_id"], json!(3));
    assert!(parse_request["job_id"].is_string());
    assert!(!session.core.has_pending_work());
    assert!(
        session
            .core
            .run_pending_work(&mut session.environment)
            .is_empty()
    );
    assert!(session.core.take_import_parse_requests().is_empty());
}

#[test]
fn delivered_progress_and_result_answer_import_parse_and_apply_then_adds_the_tables() {
    let mut session = WaitingSession::new();
    let job_id = job_id_of(&session.start_sql_parse());
    assert!(session.core.deliver_import_progress(&job_id, 3, 10));
    assert!(session.core.has_pending_work());
    let progress = session.run_pending_work();
    assert_eq!(progress_of(&progress), [(3, 10)]);
    assert!(!session.core.has_pending_work());

    assert!(
        session
            .core
            .deliver_import_result(&job_id, parsed_blog_json())
    );
    let answered = session.run_pending_work();
    assert_eq!(progress_of(&answered), [(10, 10)]);
    let response = response_in(&answered);
    assert_eq!(response["id"], json!(3));
    assert_eq!(response["ok"], json!(true));
    let result = &response["result"];
    assert_eq!(result["format"], json!("sql"));
    assert_eq!(result["conflicts"], json!(["users"]));
    assert_eq!(result["stats"]["tables"], json!(2));
    assert_eq!(
        result["warnings"],
        json!([
            { "line": 2, "message": "Earlier" },
            { "line": 9, "message": "Later" },
        ])
    );
    assert_eq!(
        result["skipped"],
        json!([{ "line": 4, "statement": "CREATE VIEW titles" }])
    );

    let applied = session.send(
        "import.apply",
        json!({ "import_id": result["import_id"], "on_conflict": "keep_both" }),
    );
    assert_eq!(response_in(&applied)["ok"], json!(true));
    assert_eq!(session.table_names(), ["users", "users_copy", "posts"]);
}

#[test]
fn a_delivered_failure_fails_import_parse_with_it() {
    let mut session = WaitingSession::new();
    let job_id = job_id_of(&session.start_sql_parse());
    let failure = CoreFailure::new(ErrorCode::ParseError, "The parser stopped at line 3");
    assert!(session.core.deliver_import_failure(&job_id, failure));
    let answered = session.run_pending_work();
    let response = response_in(&answered);
    assert_eq!(response["ok"], json!(false));
    assert_eq!(response["error"]["code"], json!("parse_error"));
    assert_eq!(
        response["error"]["message"],
        json!("The parser stopped at line 3")
    );
}

#[test]
fn a_result_that_does_not_read_as_a_parsed_import_fails_as_internal() {
    let mut session = WaitingSession::new();
    let job_id = job_id_of(&session.start_sql_parse());
    assert!(
        session
            .core
            .deliver_import_result(&job_id, json!({ "format": "sql" }))
    );
    let answered = session.run_pending_work();
    assert_eq!(response_in(&answered)["error"]["code"], json!("internal"));
}

#[test]
fn a_result_delivered_as_text_answers_import_parse_as_the_value_does() {
    let mut session = WaitingSession::new();
    let job_id = job_id_of(&session.start_sql_parse());
    assert!(
        session
            .core
            .deliver_import_result_text(&job_id, parsed_blog_json().to_string())
    );
    let answered = session.run_pending_work();
    let response = response_in(&answered);
    assert_eq!(response["ok"], json!(true));
    assert_eq!(response["result"]["stats"]["tables"], json!(2));
    assert_eq!(response["result"]["conflicts"], json!(["users"]));
}

#[test]
fn a_text_result_that_does_not_read_as_a_parsed_import_fails_as_internal() {
    let mut session = WaitingSession::new();
    let job_id = job_id_of(&session.start_sql_parse());
    assert!(
        session
            .core
            .deliver_import_result_text(&job_id, "not json".to_string())
    );
    let answered = session.run_pending_work();
    assert_eq!(response_in(&answered)["error"]["code"], json!("internal"));
    assert!(
        !session
            .core
            .deliver_import_result_text("no-such-job", "{}".to_string())
    );
}

#[test]
fn cancel_fails_the_waiting_parse_and_drops_a_late_result() {
    let mut session = WaitingSession::new();
    let job_id = job_id_of(&session.start_sql_parse());
    let cancelled = session.send("cancel", json!({ "job_id": job_id }));
    assert_eq!(response_in(&cancelled)["ok"], json!(true));
    assert!(session.core.has_pending_work());
    let answered = session.run_pending_work();
    let response = response_in(&answered);
    assert_eq!(response["id"], json!(3));
    assert_eq!(response["error"]["code"], json!("cancelled"));
    assert!(
        !session
            .core
            .deliver_import_result(&job_id, parsed_blog_json())
    );
    assert!(!session.core.has_pending_work());
}

#[test]
fn a_replaced_diagram_cancels_the_waiting_parse() {
    let mut session = WaitingSession::new();
    let job_id = job_id_of(&session.start_sql_parse());
    session.send("new", json!({ "name": "Other", "dialect": "mysql" }));
    let answered = session.run_pending_work();
    let response = response_in(&answered);
    assert_eq!(response["error"]["code"], json!("cancelled"));
    assert_eq!(
        response["error"]["message"],
        json!("Import stopped because another diagram was opened or the diagram was closed")
    );
    assert!(!session.core.deliver_import_progress(&job_id, 1, 2));
}

#[test]
fn an_unknown_job_takes_no_delivery() {
    let mut session = WaitingSession::new();
    assert!(
        !session
            .core
            .deliver_import_result("no-such-job", parsed_blog_json())
    );
}

#[test]
fn detection_picks_sql_and_refuses_text_no_importer_recognizes_at_once() {
    let mut session = WaitingSession::new();
    session.send("import.parse", json!({ "bytes": sql_bytes() }));
    let requests = session.core.take_import_parse_requests();
    assert_eq!(requests[0]["format"], json!("sql"));
    assert_eq!(requests[0]["dialect"], json!(null));

    let refused = session.send(
        "import.parse",
        json!({ "bytes": { "$bytes": "hello there".as_bytes() } }),
    );
    assert_eq!(response_in(&refused)["error"]["code"], json!("parse_error"));
    assert!(session.core.take_import_parse_requests().is_empty());
}

#[test]
fn open_of_sql_waits_for_the_parse_and_opens_a_new_diagram_with_its_log() {
    let mut session = WaitingSession::new();
    let started = session.send("open", json!({ "bytes": sql_bytes(), "name": "Blog" }));
    assert_eq!(progress_of(&started), [(0, 1)]);
    let requests = session.core.take_import_parse_requests();
    assert_eq!(requests.len(), 1);
    assert_eq!(requests[0]["format"], json!("sql"));
    assert_eq!(requests[0]["diagram_dialect"], json!(null));
    let job_id = job_id_of(&requests[0]);
    assert!(
        session
            .core
            .deliver_import_result(&job_id, parsed_blog_json())
    );
    let answered = session.run_pending_work();
    let result = &response_in(&answered)["result"];
    assert!(result["document_id"].is_string());
    assert_eq!(
        result["warnings"],
        json!([
            "Line 2: Earlier",
            "Line 9: Later",
            "Line 4: skipped CREATE VIEW titles",
        ])
    );
    assert_eq!(session.table_names(), ["users", "posts"]);
}

#[test]
fn hello_lists_the_import_requests_and_formats() {
    let mut session = WaitingSession::new();
    let hello = session.send("hello", json!({}));
    let capabilities = &response_in(&hello)["result"]["capabilities"];
    for expected in [
        "import.parse",
        "import.apply",
        "import.discard",
        "import:dbtablesketch",
        "import:sql",
        "import:rails",
        "import:dbml",
        "open:sql",
        "open:rails",
        "open:dbml",
    ] {
        assert!(
            capabilities
                .as_array()
                .is_some_and(|names| names.contains(&json!(expected))),
            "{expected} is missing"
        );
    }
}
