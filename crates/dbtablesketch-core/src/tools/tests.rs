//! `clipboard.copy` on the file format fixtures, checked against what the TypeScript core answers
//! (`tool-requests.ts`, `clipboard.ts`, `write-dbml.ts`).

use serde_json::{Value, json};

use crate::Core;
use crate::core::tests::FixedEnvironment;
use crate::dbml::write_dbml;
use crate::file_format::{read_document, write_compact_json};
use crate::model::Diagram;
use crate::protocol::Bytes;

const BLOG_FILE: &str =
    include_str!("../../../../packages/file-format/fixtures/valid/blog.dbts.json");
const EVERY_FIELD_FILE: &str =
    include_str!("../../../../packages/file-format/fixtures/valid/every-field.dbts.json");
/// A diagram file from a newer `format_version`, which opens read-only.
const NEWER_DIAGRAM_FILE: &str =
    include_str!("../../../../packages/file-format/fixtures/newer/blog-version-6.dbts.json");

const USERS_TABLE_ID: &str = "01a2291d-7571-7137-9195-a41b879f8eca";
const POSTS_TABLE_ID: &str = "01a2291d-7571-713b-bbb7-9ca1f3ea590a";
/// The Sales group of `every-field`: it brings customers, orders, its note, their enum and schema.
const SALES_GROUP_ID: &str = "01a2291d-7571-7140-82f0-63944edbbcb4";

struct ClipboardSession {
    core: Core,
    environment: FixedEnvironment,
    next_request_id: u64,
}

impl ClipboardSession {
    fn without_document() -> Self {
        Self {
            core: Core::new("9.9.9"),
            environment: FixedEnvironment::new(),
            next_request_id: 1,
        }
    }

    fn with_file(file_text: &str) -> Self {
        let mut session = Self::without_document();
        let opened = session.send(
            "open",
            json!({ "bytes": Bytes(file_text.as_bytes().to_vec()).into_json() }),
        );
        assert_eq!(opened["ok"], json!(true), "the file opens: {opened}");
        session
    }

    fn send(&mut self, request_type: &str, payload: Value) -> Value {
        let request = json!({
            "v": 1, "id": self.next_request_id, "type": request_type, "payload": payload,
        });
        self.next_request_id += 1;
        let messages = self.core.handle_message(&request, &mut self.environment);
        messages.last().cloned().expect("a response")
    }

    /// The `json` and `dbml` texts of a successful copy.
    fn copy(&mut self, ids: Value) -> (String, String) {
        let response = self.send("clipboard.copy", json!({ "ids": ids }));
        assert_eq!(response["ok"], json!(true), "the copy answers: {response}");
        let result = &response["result"];
        let text_of = |key: &str| result[key].as_str().expect("a text").to_owned();
        (text_of("json"), text_of("dbml"))
    }

    fn copy_error(&mut self, payload: Value) -> Value {
        let response = self.send("clipboard.copy", payload);
        assert_eq!(response["ok"], json!(false), "the copy fails: {response}");
        response["error"].clone()
    }
}

/// A value as the payload's text writes it, read back, so whole numbers compare as the parsed
/// payload's do.
fn as_written(value: &impl serde::Serialize) -> Value {
    serde_json::from_str(&write_compact_json(value)).expect("compact JSON reads back")
}

fn diagram_of(file_text: &str) -> Diagram {
    read_document(file_text.as_bytes())
        .expect("a valid fixture")
        .diagram
}

#[test]
fn clipboard_copy_needs_an_open_diagram_and_ids() {
    let mut session = ClipboardSession::without_document();
    let error = session.copy_error(json!({ "ids": [USERS_TABLE_ID] }));
    assert_eq!(error["code"], json!("no_document"));
    let mut session = ClipboardSession::with_file(BLOG_FILE);
    for payload in [json!({ "ids": [] }), json!({ "ids": "t-users" }), json!({})] {
        let error = session.copy_error(payload);
        assert_eq!(
            error,
            json!({
                "code": "invalid_request",
                "message": "clipboard.copy needs at least one id",
            })
        );
    }
    let error = session.copy_error(json!({ "ids": ["t-missing"] }));
    assert_eq!(
        error,
        json!({
            "code": "not_found",
            "message": "Object t-missing does not exist",
            "details": { "id": "t-missing" },
        })
    );
}

#[test]
fn clipboard_copy_gives_our_payload_and_its_dbml() {
    let mut session = ClipboardSession::with_file(BLOG_FILE);
    let (json_text, dbml) = session.copy(json!([POSTS_TABLE_ID, USERS_TABLE_ID]));
    let document = diagram_of(BLOG_FILE);
    let payload: Value = serde_json::from_str(&json_text).expect("the payload is JSON");
    assert_eq!(payload["format"], json!("dbtablesketch-clipboard"));
    assert_eq!(payload["format_version"], json!(1));
    assert_eq!(payload["dialect"], json!("postgresql"));
    // Both tables of the blog: the whole schema and its table layout, in the document's order.
    assert_eq!(payload["schema"], as_written(&document.schema));
    assert_eq!(
        payload["layout"]["tables"],
        as_written(&document.layout.tables)
    );
    assert_eq!(dbml, write_dbml(&document.schema));
    assert!(dbml.contains("Table users {"), "{dbml}");
    let (json_text, dbml) = session.copy(json!([USERS_TABLE_ID]));
    let payload: Value = serde_json::from_str(&json_text).expect("the payload is JSON");
    assert_eq!(payload["schema"]["relationships"], json!([]));
    assert!(!dbml.contains("Ref"), "{dbml}");
}

#[test]
fn the_json_text_is_compact_with_the_typescript_field_order_and_javascript_numbers() {
    let mut session = ClipboardSession::with_file(EVERY_FIELD_FILE);
    let (json_text, dbml) = session.copy(json!([SALES_GROUP_ID]));
    assert!(
        json_text.starts_with(
            r#"{"format":"dbtablesketch-clipboard","format_version":1,"dialect":"postgresql","schema":{"schemas":[{"id":"#
        ),
        "{json_text}"
    );
    assert!(
        json_text.contains(r#","layout":{"tables":{"#),
        "{json_text}"
    );
    assert!(
        !json_text.contains(".0,") && !json_text.contains(".0}"),
        "{json_text}"
    );
    assert!(!json_text.contains('\n'), "the text is compact");
    assert!(dbml.starts_with("Enum core.order_status {\n"), "{dbml}");
    assert!(
        dbml.contains("TableGroup Sales {\n  core.customers\n  core.orders\n}"),
        "{dbml}"
    );
}

#[test]
fn a_read_only_diagram_copies_too() {
    let mut session = ClipboardSession::with_file(NEWER_DIAGRAM_FILE);
    let (json_text, _) = session.copy(json!([USERS_TABLE_ID]));
    assert!(json_text.contains(r#""name":"users""#), "{json_text}");
}
