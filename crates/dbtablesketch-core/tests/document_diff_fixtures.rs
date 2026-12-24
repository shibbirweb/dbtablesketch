//! The shared pairs for `diff` (`packages/core-protocol/fixtures/document-diff/`): comparing
//! `<case>.base.dbts.json` with `<case>.other.dbts.json` must give exactly `<case>.diff.json`,
//! which the TypeScript core's test (`ts-core/document-diff-fixtures.test.ts`) checks on the same
//! files (VH-05.1).

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use dbtablesketch_core::file_format::write_compact_json;
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

/// A fixed clock and zero random bytes: `diff` needs neither.
struct FixedEnvironment;

impl CoreEnvironment for FixedEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(0);
    }
}

fn fixtures_folder() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/document-diff")
}

fn fixture_bytes(file_name: &str) -> Vec<u8> {
    let path = fixtures_folder().join(file_name);
    fs::read(&path).unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

/// The case names, sorted: every `<case>.diff.json` in the folder.
fn case_names() -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(fixtures_folder())
        .expect("the pairs can be listed")
        .filter_map(|entry| {
            let file_name = entry.expect("a fixture entry").file_name();
            let case_name = file_name.to_string_lossy();
            case_name.strip_suffix(".diff.json").map(str::to_owned)
        })
        .collect();
    names.sort();
    names
}

/// Sends one request and returns every message it caused, the response last.
fn send(core: &mut Core, request_type: &str, payload: Value) -> Vec<Value> {
    let request = json!({ "v": 1, "id": 1, "type": request_type, "payload": payload });
    core.handle_message(&request, &mut FixedEnvironment)
}

fn diff_payload(base: &[u8], other: &[u8]) -> Value {
    json!({ "base": Bytes::marker_of(base), "other": Bytes::marker_of(other) })
}

/// The answer to `diff` for two files, from a core with no document open.
fn diff_of(base: &[u8], other: &[u8]) -> Value {
    let messages = send(&mut Core::new("0.0.0"), "diff", diff_payload(base, other));
    assert_eq!(messages.len(), 1, "diff announces nothing");
    assert_eq!(messages[0]["ok"], json!(true), "{}", messages[0]["error"]);
    messages[0]["result"].clone()
}

/// The response's error code, for a request that must fail.
fn error_code(messages: &[Value]) -> &Value {
    &messages.last().expect("a response")["error"]["code"]
}

// AC: VH-05.1
#[test]
fn every_pair_gives_the_expected_difference() {
    let case_names = case_names();
    assert!(case_names.len() >= 8, "the pairs are missing");
    for case_name in case_names {
        let answer = diff_of(
            &fixture_bytes(&format!("{case_name}.base.dbts.json")),
            &fixture_bytes(&format!("{case_name}.other.dbts.json")),
        );
        let expected: Value =
            serde_json::from_slice(&fixture_bytes(&format!("{case_name}.diff.json")))
                .expect("an expected answer is JSON");
        // As text, numbers written as JavaScript writes them, so both cores give the same bytes.
        assert_eq!(
            write_compact_json(&answer),
            write_compact_json(&expected),
            "{case_name}"
        );
    }
}

// AC: VH-05.1
#[test]
fn comparing_leaves_the_open_document_its_history_and_its_revision_as_they_are() {
    let base = fixture_bytes("renames.base.dbts.json");
    let other = fixture_bytes("renames.other.dbts.json");
    let mut core = Core::new("0.0.0");
    send(
        &mut core,
        "open",
        json!({ "bytes": Bytes::marker_of(&base) }),
    );
    send(
        &mut core,
        "apply",
        json!({
            "label": "Rename",
            "merge_key": null,
            "ops": [{ "op": "table.update", "id": "t-users", "set": { "name": "people" } }],
        }),
    );
    let serialize = json!({ "format": "dbtablesketch", "mark_saved": false });
    let saved_before = send(&mut core, "serialize", serialize.clone());
    let compared = send(&mut core, "diff", diff_payload(&base, &other));
    assert_eq!(compared.len(), 1, "diff announces nothing");
    assert_eq!(compared[0]["revision"], saved_before[0]["revision"]);
    assert_eq!(send(&mut core, "serialize", serialize), saved_before);
    let undone = send(&mut core, "undo", json!({}));
    assert_eq!(undone.last().expect("a response")["ok"], json!(true));
}

// AC: VH-05.1
#[test]
fn files_that_cannot_be_read_are_refused() {
    let file = fixture_bytes("same.base.dbts.json");
    let mut core = Core::new("0.0.0");
    let missing = json!({ "base": Bytes::marker_of(&file) });
    assert_eq!(
        error_code(&send(&mut core, "diff", missing)),
        "invalid_request"
    );
    let not_json = diff_payload(b"not a diagram", &file);
    assert_eq!(
        error_code(&send(&mut core, "diff", not_json)),
        "parse_error"
    );
    let not_a_diagram = diff_payload(&file, b"{}");
    assert_eq!(
        error_code(&send(&mut core, "diff", not_a_diagram)),
        "unsupported"
    );
}

/// The blog's file with its first table copied until there are `table_count`, each table and
/// column with an id of its own, and each table's name changed by `name_prefix`.
fn large_file(table_count: usize, name_prefix: &str) -> Vec<u8> {
    let mut document: Value =
        serde_json::from_slice(&fixture_bytes("same.base.dbts.json")).expect("a diagram");
    let first_table = document["schema"]["tables"][0].clone();
    let first_place = document["layout"]["tables"]["t-users"].clone();
    for number in 0..table_count {
        let mut table = first_table.clone();
        let table_id = format!("table-{number}");
        table["id"] = json!(table_id);
        table["name"] = json!(format!("{name_prefix}_{number}"));
        table["records"] = Value::Null;
        for column in table["columns"].as_array_mut().expect("columns") {
            column["id"] = json!(format!("{table_id}-{}", column["name"]));
        }
        document["layout"]["tables"][&table_id] = first_place.clone();
        let tables = document["schema"]["tables"].as_array_mut();
        tables.expect("tables").push(table);
    }
    document.to_string().into_bytes()
}

// AC: VH-05.1
#[test]
fn two_documents_of_2000_tables_are_compared_in_time() {
    let (base, other) = (large_file(2000, "before"), large_file(2000, "after"));
    let start = Instant::now();
    let answer = diff_of(&base, &other);
    // An unoptimized build on a slow runner; a comparison that looks through every table for
    // every table takes minutes here.
    assert!(
        start.elapsed() < Duration::from_secs(20),
        "{:?}",
        start.elapsed()
    );
    assert_eq!(answer["changed"].as_array().map(Vec::len), Some(2000));
    assert_eq!(answer["added"], json!([]));
    assert_eq!(answer["removed"], json!([]));
}
