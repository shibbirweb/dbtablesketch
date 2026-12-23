//! The shared Ruby cases (`packages/core-protocol/fixtures/rails-calls/`): the calls each source
//! makes, or how it is refused, as the TypeScript core's test
//! (`ts-core/import/rails/ruby-calls-fixtures.test.ts`) wrote them.

#![cfg(feature = "import")]

use std::fs;
use std::path::Path;
use std::time::{Duration, Instant};

use dbtablesketch_core::import::rails::read_ruby_calls;
use dbtablesketch_core::protocol::ErrorCode;
use serde_json::{Value, json};

fn shared_cases() -> Vec<Value> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/rails-calls/cases.json");
    let text = fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    serde_json::from_str(&text).expect("the cases are a JSON list")
}

fn source_of(case: &Value) -> &str {
    case["source"].as_str().expect("a source")
}

#[test]
fn both_cores_read_the_same_calls() {
    let cases = shared_cases();
    let mut read_count = 0;
    for case in cases.iter().filter(|case| case.get("calls").is_some()) {
        let calls = read_ruby_calls(source_of(case))
            .unwrap_or_else(|failure| panic!("{}: {}", case["name"], failure.message));
        assert_eq!(json!(calls), case["calls"], "{}", case["name"]);
        read_count += 1;
    }
    assert!(read_count > 20, "only {read_count} cases have calls");
}

// AC: IM-10.7
#[test]
fn both_cores_refuse_the_same_ruby_at_the_same_place() {
    let cases = shared_cases();
    let mut refused_count = 0;
    for case in cases.iter().filter(|case| case.get("failure").is_some()) {
        let Err(failure) = read_ruby_calls(source_of(case)) else {
            panic!("{} is refused", case["name"]);
        };
        assert_eq!(failure.code, ErrorCode::ParseError, "{}", case["name"]);
        let details = failure.details.expect("details");
        let refusal = json!({
            "message": failure.message,
            "line": details["line"],
            "column": details["column"],
        });
        assert_eq!(refusal, case["failure"], "{}", case["name"]);
        refused_count += 1;
    }
    assert!(refused_count > 15, "only {refused_count} cases are refused");
}

const TEN_MEGABYTES: usize = 10 * 1024 * 1024;
/// Wide enough for a slow machine; a reader that goes over the text again and again takes hours.
const WIDEST_TIME: Duration = Duration::from_secs(60);

#[test]
fn a_large_file_of_columns_is_read_in_time_that_grows_with_it() {
    let started = Instant::now();
    let column = "    t.string \"name\", default: \"\", null: false";
    for line_end in ["\n", ";"] {
        let count = TEN_MEGABYTES / (column.len() + 1);
        let columns = format!("{column}{line_end}").repeat(count);
        let source = format!("create_table \"a\" do |t|\n{columns}end\n");
        let calls = read_ruby_calls(&source).expect("the columns are read");
        let block = calls[0].block.as_ref().expect("a block");
        assert_eq!(block.calls.len(), count);
    }
    assert!(started.elapsed() < WIDEST_TIME, "{:?}", started.elapsed());
}

// AC: IM-10.7
#[test]
fn a_large_file_of_open_brackets_is_refused() {
    let started = Instant::now();
    for opening in ["(", "[", "{", "f(", "do ", "[ do ", "-> {", "\"#{"] {
        let source = format!("f {}", opening.repeat(TEN_MEGABYTES / opening.len()));
        assert!(read_ruby_calls(&source).is_err(), "{opening}");
    }
    assert!(started.elapsed() < WIDEST_TIME, "{:?}", started.elapsed());
}
