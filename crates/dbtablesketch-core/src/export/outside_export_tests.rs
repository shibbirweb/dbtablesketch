//! A core without the `file-exports` feature (`core.wasm`): an `export` of a format it leaves to
//! `export.wasm` is checked in the core, hands the host one request with the open document, waits, and answers
//! with what the host delivers.

use serde_json::{Value, json};

use super::WrittenExport;
use crate::Core;
use crate::core::tests::FixedEnvironment;
use crate::file_format::read_written_document;
use crate::protocol::{Bytes, CoreFailure, ErrorCode};

/// A diagram file from a newer `format_version`, which opens read-only.
const NEWER_DIAGRAM_FILE: &str =
    include_str!("../../../../packages/file-format/fixtures/newer/blog-version-9.dbts.json");

/// A core with a MySQL diagram holding a `users` table.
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
        session.send("new", json!({ "name": "Shop", "dialect": "mysql" }));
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

    /// Runs every slice that has work and returns the one answer they sent.
    fn answer(&mut self) -> Value {
        let mut messages = Vec::new();
        while self.core.has_pending_work() {
            messages.extend(self.core.run_pending_work(&mut self.environment));
        }
        response_in(&messages).clone()
    }

    /// Starts an export of everything as Laravel migrations and returns its job id.
    fn start_export(&mut self) -> String {
        self.send("export", json!({ "format": "laravel", "scope": "all" }));
        let export = self.core.take_export_request().expect("an export request");
        export.request["job_id"]
            .as_str()
            .expect("a job id")
            .to_owned()
    }
}

fn response_in(messages: &[Value]) -> &Value {
    messages
        .iter()
        .find(|message| message.get("ok").is_some())
        .expect("a response")
}

fn written(filename: &str) -> WrittenExport {
    WrittenExport {
        filename: filename.to_owned(),
        mime: "application/zip".to_owned(),
        bytes: vec![80, 75, 0, 255],
    }
}

// AC: EX-03.1
#[test]
fn an_export_hands_out_one_request_with_the_document_and_waits() {
    let mut session = WaitingSession::new();
    let scope = json!({ "ids": ["t-users"] });
    let started = session.send("export", json!({ "format": "laravel", "scope": scope }));
    assert_eq!(started.len(), 1, "{started:?}");
    assert_eq!(started[0]["event"], json!("progress"));
    assert!(!session.core.has_pending_work());
    assert!(session.core.take_import_parse_requests().is_empty());

    let export = session.core.take_export_request().expect("a request");
    assert_eq!(
        export.request,
        json!({
            "job_id": started[0]["payload"]["job_id"],
            "request_id": 3,
            "format": "laravel",
            "scope": scope,
            "options": {},
            "exported_at": session.environment.now_milliseconds,
        })
    );
    let document = read_written_document(&export.document_bytes).expect("a diagram");
    let open = session.core.state_for_tests().open.as_ref();
    assert_eq!(document, open.expect("a document").diagram);
    assert!(session.core.take_export_request().is_none());
}

// AC: EX-03.1
#[test]
fn a_delivered_export_answers_the_request() {
    let mut session = WaitingSession::new();
    let job_id = session.start_export();
    let export = written("Shop.zip");
    let expected = export.clone().into_json();
    assert!(session.core.deliver_export_result(&job_id, export));
    let answer = session.answer();
    assert_eq!(answer["id"], json!(3));
    assert_eq!(answer["ok"], json!(true));
    assert_eq!(answer["result"], expected);
    assert_eq!(
        Bytes::from_json(&answer["result"]["bytes"]).map(|bytes| bytes.0),
        Some(vec![80, 75, 0, 255])
    );
}

#[test]
fn a_delivered_failure_fails_the_export_with_it() {
    let mut session = WaitingSession::new();
    let job_id = session.start_export();
    let failure = CoreFailure::new(ErrorCode::Unsupported, "Not for this database");
    assert!(session.core.deliver_export_failure(&job_id, failure));
    let answer = session.answer();
    assert_eq!(
        answer["error"],
        json!({ "code": "unsupported", "message": "Not for this database" })
    );
}

#[test]
fn a_cancelled_export_fails_and_its_late_answer_is_dropped() {
    let mut session = WaitingSession::new();
    let job_id = session.start_export();
    session.send("cancel", json!({ "job_id": job_id }));
    let answer = session.answer();
    assert_eq!(answer["id"], json!(3));
    assert_eq!(answer["error"]["code"], json!("cancelled"));
    assert_eq!(answer["error"]["message"], json!("Export was cancelled"));
    assert!(
        !session
            .core
            .deliver_export_result(&job_id, written("late.zip"))
    );
    assert!(!session.core.has_pending_work());
}

#[test]
fn a_second_export_while_one_waits_gets_its_own_answer() {
    let mut session = WaitingSession::new();
    let first_job_id = session.start_export();
    let second_job_id = session.start_export();
    assert_ne!(first_job_id, second_job_id);
    assert!(
        session
            .core
            .deliver_export_result(&second_job_id, written("second.zip"))
    );
    let second = session.answer();
    assert_eq!(second["id"], json!(4));
    assert_eq!(second["result"]["filename"], json!("second.zip"));
    assert!(
        session
            .core
            .deliver_export_result(&first_job_id, written("first.zip"))
    );
    let first = session.answer();
    assert_eq!(first["id"], json!(3));
    assert_eq!(first["result"]["filename"], json!("first.zip"));
}

#[test]
fn a_wrong_scope_or_options_fail_at_once_without_a_job() {
    let mut session = WaitingSession::new();
    for (payload, code, message) in [
        (
            json!({ "format": "laravel", "scope": { "ids": ["t-missing"] } }),
            "not_found",
            "Object t-missing does not exist",
        ),
        (
            json!({ "format": "sql", "scope": { "ids": [] } }),
            "invalid_request",
            "export needs at least one id",
        ),
        (
            json!({ "format": "png", "scope": "all" }),
            "unsupported",
            "This core cannot export png yet",
        ),
        (
            json!({ "format": "laravel" }),
            "invalid_request",
            "export needs a scope: \"all\" or { ids }",
        ),
        (
            json!({ "format": "laravel", "scope": "all", "options": [] }),
            "invalid_request",
            "export options must be an object",
        ),
    ] {
        let answered = session.send("export", payload);
        assert_eq!(answered.len(), 1, "{answered:?}");
        assert_eq!(answered[0]["error"]["code"], json!(code));
        assert_eq!(answered[0]["error"]["message"], json!(message));
        assert!(session.core.take_export_request().is_none());
    }
}

#[test]
fn a_read_only_diagram_of_a_newer_version_is_handed_over_too() {
    let mut session = WaitingSession::new();
    let file_bytes = Bytes(NEWER_DIAGRAM_FILE.as_bytes().to_vec()).into_json();
    let opened = session.send("open", json!({ "bytes": file_bytes }));
    assert_eq!(response_in(&opened)["result"]["read_only"], json!(true));
    session.send("export", json!({ "format": "laravel", "scope": "all" }));
    let export = session.core.take_export_request().expect("a request");
    let document = read_written_document(&export.document_bytes).expect("a diagram");
    let open = session.core.state_for_tests().open.as_ref();
    assert_eq!(document, open.expect("a document").diagram);
}

#[test]
fn our_own_file_and_dbml_are_written_in_the_core_and_the_other_formats_wait() {
    let mut session = WaitingSession::new();
    for format in ["json", "dbml"] {
        let answered = session.send("export", json!({ "format": format, "scope": "all" }));
        assert_eq!(response_in(&answered)["ok"], json!(true), "{format}");
        assert!(session.core.take_export_request().is_none(), "{format}");
    }
    for format in [
        "sql",
        "markdown_ai",
        "laravel",
        "laravel_blueprint",
        "adonis",
    ] {
        let options = json!({ "include_records": "yes" });
        let started = session.send(
            "export",
            json!({ "format": format, "scope": "all", "options": options }),
        );
        assert_eq!(started[0]["event"], json!("progress"), "{format}");
        let export = session.core.take_export_request().expect("a request");
        assert_eq!(export.request["format"], json!(format));
        // The exporter reads its own options, so a wrong one is refused where it is.
        assert_eq!(export.request["options"], options);
    }
}

// AC: EX-02.1
#[test]
fn an_edit_made_while_an_export_waits_is_not_in_the_document_handed_over() {
    let mut session = WaitingSession::new();
    let before = {
        let open = session.core.state_for_tests().open.as_ref();
        open.expect("a document").diagram.clone()
    };
    session.send("export", json!({ "format": "sql", "scope": "all" }));
    let edited = session.send(
        "apply",
        json!({ "label": "Edit", "merge_key": null, "ops": [
            { "op": "table.update", "id": "t-users", "set": { "name": "people" } },
        ] }),
    );
    assert_eq!(response_in(&edited)["ok"], json!(true), "{edited:?}");
    let export = session.core.take_export_request().expect("a request");
    let document = read_written_document(&export.document_bytes).expect("a diagram");
    assert_eq!(document, before);
}
