//! `document.replace` (Restore version, VH-04.2, VH-04.4) through `Core`, as the app drives it:
//! the version's exact text back, one undo step, every older format version upgraded, a newer one
//! refused, and a large diagram replaced in time.

use std::fs;
use std::path::Path;
use std::time::{Duration, Instant};

use dbtablesketch_core::file_format::{read_document, write_document};
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

/// A clock that moves one second a call and fixed random bytes.
struct CountingEnvironment {
    milliseconds: u64,
}

impl CoreEnvironment for CountingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        self.milliseconds += 1_000;
        self.milliseconds
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

struct Session {
    core: Core,
    environment: CountingEnvironment,
}

impl Session {
    /// A core of this app version with the file open.
    fn opened(app_version: &str, text: &str) -> Self {
        let mut session = Self {
            core: Core::new(app_version),
            environment: CountingEnvironment {
                milliseconds: 1_765_000_000_000,
            },
        };
        session.call(
            "open",
            json!({ "bytes": Bytes(text.as_bytes().to_vec()).into_json(), "format": "dbtablesketch" }),
        );
        session
    }

    /// Every message the request caused, the response last.
    fn send(&mut self, request_type: &str, payload: Value) -> Vec<Value> {
        let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
        self.core.handle_message(&request, &mut self.environment)
    }

    fn call(&mut self, request_type: &str, payload: Value) -> Value {
        let response = self.send(request_type, payload).pop().expect("a response");
        assert_eq!(response["ok"], json!(true), "{request_type}: {response}");
        response["result"].clone()
    }

    fn apply(&mut self, operation: Value) -> Value {
        self.send(
            "apply",
            json!({ "label": "Restore version", "merge_key": null, "ops": [operation] }),
        )
        .pop()
        .expect("a response")
    }

    fn replace_with(&mut self, text: &str) -> Value {
        self.apply(json!({ "op": "document.replace", "json": text }))
    }

    /// The open diagram's file text, with `meta.updated_at` made the same everywhere.
    fn text(&mut self) -> String {
        let saved = self.call("serialize", json!({ "format": "dbtablesketch" }));
        let Some(Bytes(bytes)) = Bytes::from_json(&saved["bytes"]) else {
            panic!("serialize gives bytes: {saved}");
        };
        without_update_time(&String::from_utf8(bytes).expect("a file is text"))
    }
}

/// The file as this app writes it, but for `meta.updated_at`.
fn without_update_time(text: &str) -> String {
    let mut diagram = read_document(text.as_bytes()).expect("a diagram").diagram;
    diagram.meta.updated_at = "2026-01-01T00:00:00.000Z".to_string();
    write_document(&diagram)
}

fn app_version_of(text: &str) -> String {
    let document: Value = serde_json::from_str(text).expect("a file is JSON");
    document["meta"]["app_version"]
        .as_str()
        .expect("an app version")
        .to_string()
}

fn fixture(path: &str) -> String {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages")
        .join(path);
    fs::read_to_string(&path).unwrap_or_else(|error| panic!("{}: {error}", path.display()))
}

// AC: VH-04.2
#[test]
fn a_replaced_document_is_the_versions_text_and_undo_and_redo_are_exact() {
    let version = fixture("core-protocol/fixtures/online-shop/postgresql.dbts.json");
    let mut session = Session::opened(&app_version_of(&version), &version);
    let diagram = read_document(version.as_bytes()).expect("the shop").diagram;
    let [first_table, second_table] = &diagram.schema.tables[..2] else {
        panic!("the shop has tables");
    };
    for operation in [
        json!({ "op": "diagram.update", "set": { "name": "Changed", "description": "Much" } }),
        json!({ "op": "table.delete", "id": first_table.id }),
        json!({ "op": "table.update", "id": second_table.id, "set": { "name": "renamed" } }),
        json!({ "op": "layout.move", "moves": [{ "id": second_table.id, "x": 5000, "y": 40 }] }),
        json!({ "op": "group.delete", "id": diagram.schema.groups[0].id, "members": "delete_members" }),
        json!({ "op": "note.add", "note": { "id": "n-new", "content": "New" } }),
        json!({ "op": "dialect.change", "dialect": "mysql" }),
        json!({ "op": "settings.update", "set": { "comments_collapsed": true } }),
    ] {
        let answer = session.apply(operation);
        assert_eq!(answer["ok"], json!(true), "{answer}");
    }
    let edited = session.text();
    assert_ne!(edited, without_update_time(&version));

    let answer = session.replace_with(&version);
    assert_eq!(answer["ok"], json!(true), "{answer}");
    assert_eq!(session.text(), without_update_time(&version));

    session.call("undo", json!({}));
    assert_eq!(session.text(), edited);
    // The steps before the replacement are still there, and come back after it.
    session.call("undo", json!({}));
    session.call("redo", json!({}));
    assert_eq!(session.text(), edited);
    session.call("redo", json!({}));
    assert_eq!(session.text(), without_update_time(&version));
}

// AC: VH-04.4
#[test]
fn every_older_version_is_upgraded_and_a_newer_one_is_refused() {
    let current = fixture("file-format/fixtures/valid/empty.dbts.json");
    for version in 1..=7 {
        let older = fixture(&format!(
            "file-format/fixtures/upgrade/blog-version-{version}.dbts.json"
        ));
        let mut session = Session::opened(&app_version_of(&older), &current);
        let id = read_document(current.as_bytes()).expect("empty").diagram.id;
        let answer = session.replace_with(&older);
        assert_eq!(answer["ok"], json!(true), "version {version}: {answer}");
        let mut upgraded = read_document(older.as_bytes()).expect("a blog").diagram;
        upgraded.id = id;
        assert_eq!(
            session.text(),
            without_update_time(&write_document(&upgraded)),
            "version {version}"
        );
    }

    let mut session = Session::opened("0.0.0", &current);
    let before = session.text();
    for (file, message) in [
        (
            "newer/blog-version-9.dbts.json",
            "This version was tagged by a newer app.",
        ),
        (
            "newer/tables-as-map-version-9.dbts.json",
            "cannot be shown. Update DBTableSketch to open it.",
        ),
        // No shipped step reads the synthetic version 0 (fixtures/README.md).
        ("upgrade/blog-version-0.dbts.json", "cannot upgrade"),
    ] {
        let answer = session.replace_with(&fixture(&format!("file-format/fixtures/{file}")));
        assert_eq!(answer["error"]["code"], json!("unsupported"), "{answer}");
        let text = answer["error"]["message"].as_str().expect("a message");
        assert!(text.contains(message), "{file}: {text}");
        assert_eq!(session.text(), before, "{file} changed nothing");
    }
    let answer = session.apply(json!({ "op": "document.replace" }));
    assert_eq!(answer["error"]["code"], json!("invalid_op"), "{answer}");
}

/// 2,000 tables of 10 columns, each with a relationship to the next, named by `prefix`.
fn large_diagram(prefix: &str) -> String {
    let table_count = 2_000;
    let mut document: Value =
        serde_json::from_str(&fixture("file-format/fixtures/valid/empty.dbts.json"))
            .expect("the empty diagram is JSON");
    let bigint = json!({ "name": "bigint", "params": [], "array_dims": 0 });
    let columns = |table: usize| -> Vec<Value> {
        (0..10)
            .map(|column| {
                json!({
                    "id": format!("{prefix}-c-{table}-{column}"), "name": format!("column_{column}"),
                    "type": bigint, "nullable": false, "primary_key": column == 0,
                    "unique": false, "auto_increment": false, "identity": null,
                    "unsigned": false, "default": null, "checks": [], "comment": "",
                })
            })
            .collect()
    };
    document["schema"]["tables"] = (0..table_count)
        .map(|table| {
            json!({
                "id": format!("{prefix}-t-{table}"), "schema_id": null,
                "name": format!("table_{table}"), "alias": null, "comment": "", "color": null,
                "group_id": null, "columns": columns(table), "indexes": [], "checks": [],
                "records": null,
            })
        })
        .collect();
    document["schema"]["relationships"] = (0..table_count - 1)
        .map(|table| {
            json!({
                "id": format!("{prefix}-r-{table}"), "name": null, "kind": "many_to_one",
                "from": { "table_id": format!("{prefix}-t-{table}"), "column_ids": [format!("{prefix}-c-{table}-1")] },
                "to": { "table_id": format!("{prefix}-t-{}", table + 1), "column_ids": [format!("{prefix}-c-{}-0", table + 1)] },
                "from_optional": false, "to_optional": false, "on_delete": null,
                "on_update": null, "color": null, "comment": "",
            })
        })
        .collect();
    document.to_string()
}

// AC: VH-04.2
#[test]
fn a_document_of_2000_tables_is_replaced_and_taken_back_in_time() {
    let version = large_diagram("version");
    let mut session = Session::opened("0.0.0", &large_diagram("open"));
    let started = Instant::now();
    let answer = session.replace_with(&version);
    assert_eq!(answer["ok"], json!(true), "{answer}");
    let replaced = started.elapsed();
    session.call("undo", json!({}));
    let elapsed = started.elapsed();
    println!(
        "replaced in {replaced:?}, undone in {:?}",
        elapsed - replaced
    );
    // Far above what it takes, so only a cost that grows with the square of the size fails.
    assert!(
        elapsed < Duration::from_secs(15),
        "2,000 tables took {elapsed:?}"
    );
}
