//! The shared issue fixtures (`packages/core-protocol/fixtures/issues/`): each `<case>.dbts.json`
//! must give exactly the issues in `<case>.issues.json`, which the TypeScript core's test
//! (`validation/issue-fixtures.test.ts`) checks on the same files, so both cores report the same
//! codes, messages and object ids (CR-03.4).

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::file_format::read_document;
use dbtablesketch_core::validation::{VALIDATION_RULES, validate_document};
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

fn fixtures_folder() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packages/core-protocol/fixtures/issues")
}

/// The case names, sorted: every `<case>.dbts.json` in the folder.
fn case_names() -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(fixtures_folder())
        .expect("the issue fixtures can be listed")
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

fn expected_issues(case_name: &str) -> Value {
    serde_json::from_slice(&fixture_bytes(&format!("{case_name}.issues.json")))
        .expect("an issues file is JSON")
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

// AC: CR-03.4
#[test]
fn every_issue_fixture_gives_the_typescript_cores_issues() {
    let case_names = case_names();
    assert!(case_names.len() >= 8, "the fixtures are missing");
    for case_name in &case_names {
        let read = read_document(&fixture_bytes(&format!("{case_name}.dbts.json")))
            .unwrap_or_else(|problem| panic!("{case_name} can be read: {problem:?}"));
        let issues = serde_json::to_value(validate_document(&read.diagram)).expect("issues");
        assert_eq!(issues, expected_issues(case_name), "{case_name}");
    }
}

// AC: CR-03.4
#[test]
fn opening_each_issue_fixture_pushes_its_issues_and_validate_answers_them() {
    for case_name in case_names() {
        let expected = expected_issues(&case_name);
        let mut core = Core::new("0.0.0");
        let environment = &mut FixedEnvironment;
        let bytes = fixture_bytes(&format!("{case_name}.dbts.json"));
        let opened = core.handle_message(
            &request(1, "open", json!({ "bytes": { "$bytes": bytes } })),
            environment,
        );
        let pushed = opened
            .iter()
            .find(|message| message["event"] == json!("issues"))
            .unwrap_or_else(|| panic!("{case_name}: open pushed no issues: {opened:?}"));
        assert_eq!(pushed["payload"], expected, "{case_name}");
        let validated = core.handle_message(&request(2, "validate", json!({})), environment);
        assert_eq!(
            validated.last().expect("a response")["result"],
            expected,
            "{case_name}"
        );
    }
}

// AC: CR-03.4
#[test]
fn the_issue_fixtures_cover_every_rule_and_a_clean_document() {
    let mut seen_codes = BTreeSet::new();
    let mut has_clean_case = false;
    for case_name in case_names() {
        let expected = expected_issues(&case_name);
        let all_issues: Vec<&Value> = ["errors", "warnings"]
            .iter()
            .flat_map(|severity| expected[severity].as_array().expect("a list"))
            .collect();
        has_clean_case |= all_issues.is_empty();
        seen_codes.extend(
            all_issues
                .iter()
                .map(|issue| issue["code"].as_str().expect("a code").to_string()),
        );
    }
    assert!(has_clean_case, "no fixture is clean");
    for rule in VALIDATION_RULES {
        assert!(
            seen_codes.contains(rule.code()),
            "no fixture reports {}",
            rule.code()
        );
    }
}
