//! The parsed import crosses the import boundary as JSON (D1 of the rust-core-wasm plan):
//! `import.wasm` serializes what it parsed and `core.wasm` reads it back. Every SQL fixture and
//! every valid file format fixture, parsed natively, must read back from its JSON unchanged.

#![cfg(feature = "import")]

use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::CoreEnvironment;
use dbtablesketch_core::import::{
    ImportInput, ImportStep, Importer, JsonImporter, ParsedImport, SqlImporter, text_of,
};
use dbtablesketch_core::jobs::WorkSlice;
use serde_json::{Map, Value};

/// A clock that never moves, so one slice reads the whole input.
struct StoppedClock;

impl CoreEnvironment for StoppedClock {
    fn now_milliseconds(&mut self) -> u64 {
        0
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

fn repository_folder(relative_path: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join(relative_path)
}

/// The 19 SQL fixtures, by their path in the TypeScript core's fixture folder.
fn sql_fixture_paths() -> Vec<String> {
    let path =
        repository_folder("packages/core-protocol/fixtures/sql-statements/statement-lines.json");
    let text = fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()));
    let statement_lines: Map<String, Value> =
        serde_json::from_str(&text).expect("the statement lines are a JSON object");
    statement_lines.keys().cloned().collect()
}

fn parse_natively(importer: &dyn Importer, bytes: Vec<u8>) -> ParsedImport {
    let mut parse = importer
        .start(ImportInput {
            text: text_of(&bytes),
            bytes,
            dialect: None,
            diagram_dialect: None,
            failed_statements: Vec::new(),
        })
        .expect("this build reads the format");
    let mut environment = StoppedClock;
    loop {
        match parse.advance(&mut WorkSlice::new(&mut environment)) {
            Ok(ImportStep::Finished(parsed)) => return *parsed,
            Ok(ImportStep::Working { .. }) => {}
            Err(failure) => panic!("the import fails: {failure:?}"),
        }
    }
}

fn assert_round_trips(fixture_name: &str, parsed: &ParsedImport) {
    let json_text = serde_json::to_string(parsed).expect("a parsed import serializes");
    let read_back: ParsedImport = serde_json::from_str(&json_text)
        .unwrap_or_else(|error| panic!("{fixture_name} reads back: {error}"));
    assert!(
        read_back == *parsed,
        "{fixture_name} changed on its way through JSON"
    );
}

#[test]
fn every_sql_fixture_reads_back_from_its_json_unchanged() {
    let fixture_paths = sql_fixture_paths();
    assert_eq!(fixture_paths.len(), 19, "the 19 SQL fixtures");
    let fixture_folder = repository_folder("apps/web/src/lib/core/ts-core/import/sql/fixtures");
    for fixture_path in &fixture_paths {
        let bytes = fs::read(fixture_folder.join(fixture_path))
            .unwrap_or_else(|error| panic!("{fixture_path} can be read: {error}"));
        let parsed = parse_natively(&SqlImporter, bytes);
        assert!(
            !parsed.schema.tables.is_empty(),
            "{fixture_path} has tables"
        );
        assert_round_trips(fixture_path, &parsed);
    }
}

#[test]
fn every_valid_file_format_fixture_reads_back_from_its_json_unchanged() {
    let folder = repository_folder("packages/file-format/fixtures/valid");
    let mut fixture_names: Vec<String> = fs::read_dir(&folder)
        .unwrap_or_else(|error| panic!("{} can be listed: {error}", folder.display()))
        .filter_map(|entry| entry.ok())
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .filter(|file_name| file_name.ends_with(".dbts.json"))
        .collect();
    fixture_names.sort();
    assert!(
        fixture_names.len() >= 3,
        "the valid fixtures: {fixture_names:?}"
    );
    for fixture_name in &fixture_names {
        let bytes = fs::read(folder.join(fixture_name))
            .unwrap_or_else(|error| panic!("{fixture_name} can be read: {error}"));
        assert_round_trips(fixture_name, &parse_natively(&JsonImporter, bytes));
    }
}
