//! `catalog.get`, `layout.auto`'s refusals and undo step, and `clipboard.copy` on the file format
//! fixtures, checked against what the TypeScript core answers (`tool-requests.ts`,
//! `type-catalog/`, `clipboard.ts`, `write-dbml.ts`). The layout itself is checked on the shared
//! cases in `tests/auto_layout_fixtures.rs`.

use serde_json::{Value, json};

use crate::Core;
use crate::core::tests::FixedEnvironment;
use crate::dbml::write_dbml;
use crate::file_format::{read_document, write_compact_json};
use crate::model::Diagram;
use crate::protocol::Bytes;
use crate::tools::tidy_layout;

const BLOG_FILE: &str =
    include_str!("../../../../packages/file-format/fixtures/valid/blog.dbts.json");
const EVERY_FIELD_FILE: &str =
    include_str!("../../../../packages/file-format/fixtures/valid/every-field.dbts.json");
/// A diagram file from a newer `format_version`, which opens read-only.
const NEWER_DIAGRAM_FILE: &str =
    include_str!("../../../../packages/file-format/fixtures/newer/blog-version-7.dbts.json");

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
    assert!(
        dbml.starts_with("Enum core.order_status [note: 'Where an order is'] {\n"),
        "{dbml}"
    );
    assert!(
        dbml.contains(
            "TableGroup Sales [color: #16a34a, note: 'Orders and customers'] {\n  \
             core.customers\n  core.orders\n}"
        ),
        "{dbml}"
    );
}

#[test]
fn a_read_only_diagram_copies_too() {
    let mut session = ClipboardSession::with_file(NEWER_DIAGRAM_FILE);
    let (json_text, _) = session.copy(json!([USERS_TABLE_ID]));
    assert!(json_text.contains(r#""name":"users""#), "{json_text}");
}

fn catalog_answer(session: &mut ClipboardSession, payload: Value) -> Value {
    session.send("catalog.get", payload)
}

#[test]
fn catalog_get_refuses_a_dialect_it_does_not_know() {
    let mut session = ClipboardSession::without_document();
    for payload in [
        json!({ "dialect": "oracle" }),
        json!({ "dialect": "MySQL" }),
        json!({ "dialect": 1 }),
        json!({}),
    ] {
        let response = catalog_answer(&mut session, payload);
        assert_eq!(
            response["error"],
            json!({
                "code": "invalid_request",
                "message": "dialect must be one of mysql, mariadb, postgresql, sqlserver, sqlite",
            })
        );
    }
}

// AC: DB-11.1
#[test]
fn catalog_get_needs_no_document_and_mariadb_has_its_own_types() {
    let mut session = ClipboardSession::without_document();
    let mysql = catalog_answer(&mut session, json!({ "dialect": "mysql" }));
    let mariadb = catalog_answer(&mut session, json!({ "dialect": "mariadb" }));
    assert_eq!(mysql["ok"], json!(true), "{mysql}");
    assert_eq!(mariadb["result"]["dialect"], json!("mariadb"));
    let has_type = |answer: &Value, type_name: &str| {
        answer["result"]["types"]
            .as_array()
            .expect("a list of types")
            .iter()
            .any(|catalog_type| catalog_type["name"] == json!(type_name))
    };
    for type_name in ["uuid", "inet4", "inet6"] {
        assert!(has_type(&mariadb, type_name), "{type_name}");
        assert!(!has_type(&mysql, type_name), "{type_name}");
    }
    assert_eq!(mysql["result"]["functions"][0], json!("current_timestamp"));
}

#[test]
fn catalog_get_writes_types_as_the_typescript_core_does() {
    let mut session = ClipboardSession::without_document();
    let postgresql = catalog_answer(&mut session, json!({ "dialect": "postgresql" }));
    let types = postgresql["result"]["types"]
        .as_array()
        .expect("a list of types");
    let varchar = types
        .iter()
        .find(|catalog_type| catalog_type["name"] == json!("varchar"))
        .expect("varchar");
    assert_eq!(
        as_written(varchar),
        json!({
            "name": "varchar",
            "aliases": ["character varying"],
            "params": [{ "name": "length", "required": false, "default": 255 }],
            "family": "string",
            "supports": ["array"],
            "description": "variable length, with a limit",
        })
    );
    let search_only = types
        .iter()
        .filter(|catalog_type| catalog_type.get("is_listed").is_some())
        .collect::<Vec<_>>();
    assert!(!search_only.is_empty());
    assert!(
        search_only
            .iter()
            .all(|catalog_type| catalog_type["is_listed"] == json!(false))
    );
}

// AC: DB-15.2
#[test]
fn catalog_get_says_which_sql_server_lengths_may_be_the_word_max() {
    let mut session = ClipboardSession::without_document();
    let sqlserver = catalog_answer(&mut session, json!({ "dialect": "sqlserver" }));
    let names_with_max = sqlserver["result"]["types"]
        .as_array()
        .expect("a list of types")
        .iter()
        .filter(|catalog_type| catalog_type["params"][0]["words"] == json!(["max"]))
        .map(|catalog_type| catalog_type["name"].clone())
        .collect::<Vec<_>>();
    assert_eq!(
        json!(names_with_max),
        json!(["nvarchar", "varchar", "varbinary"])
    );
}

// AC: DB-15.3
#[test]
fn catalog_get_lists_the_sql_server_default_functions() {
    let mut session = ClipboardSession::without_document();
    let sqlserver = catalog_answer(&mut session, json!({ "dialect": "sqlserver" }));
    assert_eq!(
        sqlserver["result"]["functions"],
        json!([
            "getdate",
            "getutcdate",
            "sysdatetime",
            "sysutcdatetime",
            "sysdatetimeoffset",
            "current_timestamp",
            "newid",
            "newsequentialid",
            "suser_sname",
        ])
    );
}

const EMPTY_FILE: &str =
    include_str!("../../../../packages/file-format/fixtures/valid/empty.dbts.json");
const LAYOUT_LABEL: &str = "Reset all positions";

fn layout_auto_error(session: &mut ClipboardSession, payload: Value) -> Value {
    let response = session.send("layout.auto", payload);
    assert_eq!(
        response["ok"],
        json!(false),
        "layout.auto fails: {response}"
    );
    response["error"].clone()
}

#[test]
fn layout_auto_needs_an_editable_diagram() {
    let payload = json!({ "scope": "all", "label": LAYOUT_LABEL });
    let mut session = ClipboardSession::without_document();
    let error = layout_auto_error(&mut session, payload.clone());
    assert_eq!(error["code"], json!("no_document"));
    let mut session = ClipboardSession::with_file(NEWER_DIAGRAM_FILE);
    let error = layout_auto_error(&mut session, payload);
    assert_eq!(error["code"], json!("unsupported"));
}

#[test]
fn layout_auto_lays_out_scope_all_only() {
    let mut session = ClipboardSession::with_file(BLOG_FILE);
    for scope in [
        json!({ "ids": [USERS_TABLE_ID] }),
        json!("some"),
        Value::Null,
    ] {
        let error = layout_auto_error(
            &mut session,
            json!({ "scope": scope, "label": LAYOUT_LABEL }),
        );
        assert_eq!(
            error,
            json!({
                "code": "unsupported",
                "message": "layout.auto lays out the whole diagram only (scope all)",
            })
        );
    }
    let error = layout_auto_error(&mut session, json!({ "label": LAYOUT_LABEL }));
    assert_eq!(error["code"], json!("unsupported"));
}

#[test]
fn layout_auto_needs_a_label() {
    let mut session = ClipboardSession::with_file(BLOG_FILE);
    for payload in [
        json!({ "scope": "all" }),
        json!({ "scope": "all", "label": null }),
        json!({ "scope": "all", "label": 1 }),
    ] {
        let error = layout_auto_error(&mut session, payload);
        assert_eq!(
            error,
            json!({
                "code": "invalid_request",
                "message": "layout.auto needs a label for the undo history",
            })
        );
    }
}

#[test]
fn layout_auto_takes_a_snap_step_above_0_or_none() {
    let mut session = ClipboardSession::with_file(BLOG_FILE);
    for snap_step in [json!(0), json!(-12), json!("12"), json!(true), json!([12])] {
        let error = layout_auto_error(
            &mut session,
            json!({ "scope": "all", "label": LAYOUT_LABEL, "snap_step": snap_step }),
        );
        assert_eq!(
            error,
            json!({
                "code": "invalid_request",
                "message": "snap_step must be a number above 0 or null",
            })
        );
    }
    for (snap_step, revision) in [(json!(null), 1), (json!(12), 2), (json!(0.5), 3)] {
        let response = session.send(
            "layout.auto",
            json!({ "scope": "all", "label": LAYOUT_LABEL, "snap_step": snap_step }),
        );
        assert_eq!(
            response["result"],
            json!({ "revision": revision }),
            "{response}"
        );
    }
}

#[test]
fn layout_auto_changes_nothing_in_a_diagram_without_tables() {
    let mut session = ClipboardSession::with_file(EMPTY_FILE);
    let response = session.send(
        "layout.auto",
        json!({ "scope": "all", "label": LAYOUT_LABEL }),
    );
    assert_eq!(response["result"], json!({ "revision": 0 }), "{response}");
    let undo = session.send("undo", json!({}));
    assert_eq!(undo["ok"], json!(false), "nothing to undo: {undo}");
}

#[test]
fn layout_auto_is_one_undo_step_named_by_its_label() {
    let mut session = ClipboardSession::with_file(BLOG_FILE);
    let request = json!({
        "v": 1, "id": 99, "type": "layout.auto",
        "payload": { "scope": "all", "label": LAYOUT_LABEL, "snap_step": 12 },
    });
    let messages = session
        .core
        .handle_message(&request, &mut session.environment);
    let history = messages
        .iter()
        .find(|message| message["event"] == json!("history"))
        .expect("a history event");
    assert_eq!(
        history["payload"]["undo_label"],
        json!(LAYOUT_LABEL),
        "{history}"
    );
    let undo = session.send("undo", json!({}));
    assert_eq!(undo["ok"], json!(true), "{undo}");
    let undo_again = session.send("undo", json!({}));
    assert_eq!(
        undo_again["ok"],
        json!(false),
        "one step only: {undo_again}"
    );
}

#[test]
fn javascript_round_rounds_halves_up_as_math_round_does() {
    use super::tidy_layout::javascript_round;
    let cases = [
        (2.5, 3.0),
        (-2.5, -2.0),
        (-0.5, 0.0),
        (-0.4, 0.0),
        (0.499_999_999_999_999_94, 0.0),
        (1.499_999_999_999_999_8, 1.0),
        (4_503_599_627_370_497.0, 4_503_599_627_370_497.0),
        (-7.5, -7.0),
        (7.49, 7.0),
    ];
    for (value, rounded) in cases {
        assert_eq!(javascript_round(value), rounded, "Math.round({value})");
    }
    assert!(
        javascript_round(-0.2).is_sign_positive(),
        "zero is written as 0"
    );
}

#[test]
fn a_chain_of_references_longer_than_the_call_stack_gets_its_columns() {
    let item_count = 200_000;
    let mut references = tidy_layout::Links::new();
    for item in 1..item_count {
        tidy_layout::add_link(&mut references, item - 1, item);
    }
    let items: Vec<usize> = (0..item_count).collect();
    let columns = tidy_layout::columns_by_reference(&items, &references);
    assert_eq!(columns[&0], item_count - 1);
    assert_eq!(columns[&(item_count - 1)], 0);
}

#[test]
fn a_cycle_of_references_is_cut_where_it_is_met_again() {
    let mut references = tidy_layout::Links::new();
    for (from, to) in [(0, 1), (1, 2), (2, 0), (2, 3), (3, 3)] {
        tidy_layout::add_link(&mut references, from, to);
    }
    let columns = tidy_layout::columns_by_reference(&[0, 1, 2, 3], &references);
    let in_order: Vec<usize> = (0..4).map(|item| columns[&item]).collect();
    assert_eq!(in_order, [3, 2, 1, 0]);
}
