//! The shared auto layout cases (`packages/core-protocol/fixtures/auto-layout/`): for each
//! document, view and snap step the Rust core must give the TypeScript core's Reset all
//! positions operations (`autoLayoutOperations`, whose test `ts-core/auto-layout-fixtures.test.ts`
//! writes and checks the same files), positions within 1 pixel and everything else exactly. Each
//! case is also sent through the core's messages, and the 200-table case is timed against the
//! PF-03.1 budget in `performance-budgets.json` (CR-03.10).

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use dbtablesketch_core::geometry::ViewOptions;
use dbtablesketch_core::model::Diagram;
use dbtablesketch_core::protocol::Bytes;
use dbtablesketch_core::tools::auto_layout_operations;
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

/// The case the TypeScript test generates at the PF-03.1 size.
const TIMED_CASE: &str = "generated-200-tables";

/// A clock that never moves and fixed random bytes: the layout reads neither.
struct FixedEnvironment;

impl CoreEnvironment for FixedEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_765_000_000_000
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

fn repository_path(relative_path: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join(relative_path)
}

fn auto_layout_folder() -> PathBuf {
    repository_path("packages/core-protocol/fixtures/auto-layout")
}

/// The case names, sorted.
fn case_names() -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(auto_layout_folder())
        .expect("the auto layout fixtures can be listed")
        .map(|entry| {
            entry
                .expect("a fixture folder entry")
                .file_name()
                .to_string_lossy()
                .into_owned()
        })
        .filter_map(|name| name.strip_suffix(".json").map(str::to_owned))
        .collect();
    names.sort();
    names
}

/// One case: the document, its view options, the snap step and the expected operations.
struct AutoLayoutCase {
    document_value: Value,
    view: ViewOptions,
    snap_step: Option<f64>,
    operations: Vec<Value>,
}

fn read_case(case_name: &str) -> AutoLayoutCase {
    let path = auto_layout_folder().join(format!("{case_name}.json"));
    let text = fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    let fixture: Value = serde_json::from_str(&text).expect("a case file is JSON");
    AutoLayoutCase {
        document_value: fixture["document"].clone(),
        view: ViewOptions {
            show_comments: fixture["view"]["show_comments"]
                .as_bool()
                .expect("view.show_comments"),
        },
        snap_step: fixture["snap_step"].as_f64(),
        operations: fixture["operations"]
            .as_array()
            .expect("a list of operations")
            .clone(),
    }
}

fn number(value: &Value, what: &str) -> f64 {
    value
        .as_f64()
        .unwrap_or_else(|| panic!("{what} is a number: {value}"))
}

/// Compares the operations: `layout.move` positions within 1 pixel, everything else exactly.
/// Answers the largest position difference.
fn compare_operations(case_name: &str, actual: &[Value], expected: &[Value]) -> f64 {
    assert_eq!(
        actual.len(),
        expected.len(),
        "{case_name}: the number of operations"
    );
    let mut largest_difference: f64 = 0.0;
    for (index, (actual_operation, expected_operation)) in actual.iter().zip(expected).enumerate() {
        if expected_operation["op"] != json!("layout.move") {
            assert_eq!(
                actual_operation, expected_operation,
                "{case_name}: operation {index}"
            );
            continue;
        }
        assert_eq!(actual_operation["op"], json!("layout.move"), "{case_name}");
        let actual_moves = actual_operation["moves"].as_array().expect("moves");
        let expected_moves = expected_operation["moves"].as_array().expect("moves");
        assert_eq!(
            actual_moves.len(),
            expected_moves.len(),
            "{case_name}: the number of moves"
        );
        for (actual_move, expected_move) in actual_moves.iter().zip(expected_moves) {
            let id = &expected_move["id"];
            assert_eq!(&actual_move["id"], id, "{case_name}: the moves' order");
            for axis in ["x", "y"] {
                let difference =
                    (number(&actual_move[axis], axis) - number(&expected_move[axis], axis)).abs();
                assert!(
                    difference <= 1.0,
                    "{case_name}: {id} {axis} is {} where TypeScript has {}",
                    actual_move[axis],
                    expected_move[axis]
                );
                largest_difference = largest_difference.max(difference);
            }
        }
    }
    largest_difference
}

/// A core with the case's document open and its view options set.
fn opened_core(case: &AutoLayoutCase) -> Core {
    let mut core = Core::new("0.0.0");
    let document_text = serde_json::to_string(&case.document_value).expect("JSON writes");
    let opened = send(
        &mut core,
        1,
        "open",
        json!({ "bytes": Bytes(document_text.into_bytes()).into_json() }),
    );
    assert_eq!(opened["ok"], json!(true), "the document opens: {opened}");
    let view_set = send(
        &mut core,
        2,
        "view.set",
        json!({ "show_comments": case.view.show_comments }),
    );
    assert_eq!(view_set["ok"], json!(true), "view.set: {view_set}");
    core
}

fn send(core: &mut Core, request_id: u64, request_type: &str, payload: Value) -> Value {
    let request = json!({ "v": 1, "id": request_id, "type": request_type, "payload": payload });
    let messages = core.handle_message(&request, &mut FixedEnvironment);
    messages.last().cloned().expect("a response")
}

fn layout_auto_payload(snap_step: Option<f64>) -> Value {
    json!({ "scope": "all", "label": "Reset all positions", "snap_step": snap_step })
}

// AC: CR-03.10
#[test]
fn auto_layout_gives_the_typescript_operations_on_every_shared_case() {
    let names = case_names();
    assert!(names.len() >= 10, "the cases are there: {names:?}");
    for case_name in names {
        let case = read_case(&case_name);
        let document: Diagram = serde_json::from_value(case.document_value.clone())
            .unwrap_or_else(|error| panic!("{case_name}: the document reads: {error}"));
        let operations = auto_layout_operations(&document, case.view, case.snap_step);
        let largest_difference = compare_operations(&case_name, &operations, &case.operations);
        println!("{case_name}: positions within {largest_difference} of TypeScript's");

        // Through the messages: one undo step when anything moves, none otherwise.
        let mut core = opened_core(&case);
        let answer = send(
            &mut core,
            3,
            "layout.auto",
            layout_auto_payload(case.snap_step),
        );
        assert_eq!(answer["ok"], json!(true), "{case_name}: {answer}");
        let expected_revision = u64::from(!case.operations.is_empty());
        assert_eq!(
            answer["result"],
            json!({ "revision": expected_revision }),
            "{case_name}: the revision"
        );
    }
}

/// `autoLayout` in `performance-budgets.json`: the table count, the milliseconds and how many
/// times a run that misses may be measured.
fn auto_layout_budget() -> (u64, Duration, u64) {
    let path = repository_path("performance-budgets.json");
    let text = fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    let budgets: Value = serde_json::from_str(&text).expect("the budgets file is JSON");
    let budget = &budgets["autoLayout"];
    let whole_number = |key: &str| {
        budget[key]
            .as_u64()
            .unwrap_or_else(|| panic!("autoLayout.{key} is a whole number"))
    };
    (
        whole_number("tableCount"),
        Duration::from_millis(whole_number("milliseconds")),
        whole_number("attempts"),
    )
}

// AC: CR-03.10
#[test]
fn auto_layout_lays_out_the_budget_table_count_within_the_budget() {
    let (table_count, budget, attempts) = auto_layout_budget();
    let case = read_case(TIMED_CASE);
    let tables_in_case = case.document_value["schema"]["tables"]
        .as_array()
        .map_or(0, Vec::len);
    assert_eq!(
        tables_in_case as u64, table_count,
        "{TIMED_CASE} has autoLayout.tableCount tables"
    );
    let mut measured = Vec::new();
    for _attempt in 0..attempts.max(1) {
        let mut core = opened_core(&case);
        let started = Instant::now();
        let answer = send(
            &mut core,
            3,
            "layout.auto",
            layout_auto_payload(case.snap_step),
        );
        let elapsed = started.elapsed();
        assert_eq!(answer["ok"], json!(true), "{answer}");
        measured.push(elapsed);
        if elapsed <= budget {
            break;
        }
    }
    let last = measured.last().copied().unwrap_or_default();
    println!("laying out {table_count} tables took {measured:?} (budget {budget:?})");
    assert!(
        last <= budget,
        "laying out {table_count} tables took {measured:?}, over the {budget:?} budget"
    );
}
