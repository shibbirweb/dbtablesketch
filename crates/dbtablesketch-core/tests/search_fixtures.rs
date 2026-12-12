//! The shared search fixtures (`packages/core-protocol/fixtures/search/`): each query in
//! `<case>.search.json` must give exactly its `expected` matches on `<case>.dbts.json`, which the
//! TypeScript core's test (`ts-core/search-fixtures.test.ts`) checks on the same files, so both
//! cores return the same matches in the same order (CR-03.9).

use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::search::{SearchMatchRule, search_document};
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Map, Number, Value, json};

fn fixtures_folder() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packages/core-protocol/fixtures/search")
}

/// The case names, sorted: every `<case>.dbts.json` in the folder.
fn case_names() -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(fixtures_folder())
        .expect("the search fixtures can be listed")
        .filter_map(|entry| {
            let file_name = entry.expect("a fixture entry").file_name();
            file_name
                .to_string_lossy()
                .strip_suffix(".dbts.json")
                .map(str::to_string)
        })
        .collect();
    names.sort();
    names
}

fn fixture_bytes(file_name: &str) -> Vec<u8> {
    let path = fixtures_folder().join(file_name);
    fs::read(&path).unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

/// One shared query: the `search` payload and the matches it must give.
struct SearchCase {
    payload: Map<String, Value>,
    expected: Value,
}

impl SearchCase {
    fn query(&self) -> &str {
        self.payload["query"].as_str().expect("a query")
    }

    fn limit(&self) -> usize {
        let limit = self.payload["limit"].as_u64().expect("a limit");
        usize::try_from(limit).expect("a limit that fits")
    }

    fn match_rule(&self) -> SearchMatchRule {
        self.payload
            .get("match")
            .map(|rule| serde_json::from_value(rule.clone()).expect("a match rule"))
            .unwrap_or_default()
    }
}

fn search_cases(case_name: &str) -> Vec<SearchCase> {
    let cases: Vec<Map<String, Value>> =
        serde_json::from_slice(&fixture_bytes(&format!("{case_name}.search.json")))
            .expect("a search file is a JSON list");
    cases
        .into_iter()
        .map(|mut payload| {
            let expected = payload.remove("expected").expect("each query has expected");
            SearchCase { payload, expected }
        })
        .collect()
}

/// The value with every number as a 64-bit float, so `1` and `1.0` compare equal, as they are
/// in JavaScript.
fn with_float_numbers(value: Value) -> Value {
    match value {
        Value::Number(number) => number
            .as_f64()
            .and_then(Number::from_f64)
            .map_or(Value::Null, Value::Number),
        Value::Array(items) => Value::Array(items.into_iter().map(with_float_numbers).collect()),
        Value::Object(fields) => Value::Object(
            fields
                .into_iter()
                .map(|(name, field)| (name, with_float_numbers(field)))
                .collect(),
        ),
        other => other,
    }
}

/// A fixed clock and zero random bytes; the fixtures never need new ids.
struct FixedEnvironment;

impl CoreEnvironment for FixedEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(0);
    }
}

fn request(id: u64, request_type: &str, payload: Value) -> Value {
    json!({ "v": 1, "id": id, "type": request_type, "payload": payload })
}

// AC: CR-03.9
#[test]
fn every_shared_query_gives_the_typescript_cores_matches_in_the_same_order() {
    let case_names = case_names();
    assert!(case_names.len() >= 2, "the fixtures are missing");
    for case_name in &case_names {
        let read = read_document(&fixture_bytes(&format!("{case_name}.dbts.json")))
            .unwrap_or_else(|problem| panic!("{case_name} can be read: {problem:?}"));
        for search_case in search_cases(case_name) {
            let matches = search_document(
                &read.diagram,
                search_case.query(),
                search_case.limit(),
                search_case.match_rule(),
            );
            assert_eq!(
                with_float_numbers(serde_json::to_value(matches).expect("matches")),
                with_float_numbers(search_case.expected.clone()),
                "{case_name}: {:?}",
                search_case.payload
            );
        }
    }
}

// AC: CR-03.9
#[test]
fn the_search_request_answers_every_shared_query_after_open() {
    for case_name in case_names() {
        let mut core = Core::new("0.0.0");
        let environment = &mut FixedEnvironment;
        let bytes = fixture_bytes(&format!("{case_name}.dbts.json"));
        core.handle_message(
            &request(1, "open", json!({ "bytes": { "$bytes": bytes } })),
            environment,
        );
        for (position, search_case) in search_cases(&case_name).into_iter().enumerate() {
            let request_id = u64::try_from(position).expect("a request id") + 2;
            let messages = core.handle_message(
                &request(
                    request_id,
                    "search",
                    Value::Object(search_case.payload.clone()),
                ),
                environment,
            );
            let response = messages.last().expect("a response");
            assert_eq!(
                with_float_numbers(response["result"]["matches"].clone()),
                with_float_numbers(search_case.expected),
                "{case_name}: {:?}: {response}",
                search_case.payload
            );
        }
    }
}

// AC: CR-03.9
#[test]
fn the_shared_queries_use_every_match_rule_and_find_something() {
    let all_cases: Vec<SearchCase> = case_names()
        .iter()
        .flat_map(|case_name| search_cases(case_name))
        .collect();
    for rule in [
        SearchMatchRule::Fuzzy,
        SearchMatchRule::Contains,
        SearchMatchRule::Qualified,
    ] {
        assert!(
            all_cases
                .iter()
                .any(|search_case| search_case.match_rule() == rule),
            "no shared query uses {rule:?}"
        );
    }
    let with_several_matches = all_cases
        .iter()
        .filter(|search_case| {
            search_case
                .expected
                .as_array()
                .is_some_and(|list| list.len() > 1)
        })
        .count();
    assert!(with_several_matches > 10, "too few queries rank matches");
}
