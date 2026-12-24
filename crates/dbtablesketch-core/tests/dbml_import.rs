//! The DBML import fixtures (`packages/core-protocol/fixtures/dbml-import/`): each text becomes
//! exactly the import its JSON file holds, and as many objects as were counted in the text by hand.

#![cfg(feature = "dbml-import")]

use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::CoreEnvironment;
use dbtablesketch_core::import::{DbmlImporter, ImportInput, ImportStep, Importer, ParsedImport};
use dbtablesketch_core::jobs::WorkSlice;
use dbtablesketch_core::model::Dialect;
use serde_json::{Value, json};

/// Set to write the JSON files instead of checking them.
const WRITE_VARIABLE: &str = "WRITE_DBML_IMPORT_FIXTURES";

/// A clock that never moves.
struct StoppedClock;

impl CoreEnvironment for StoppedClock {
    fn now_milliseconds(&mut self) -> u64 {
        0
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        bytes.fill(7);
    }
}

fn fixture_path(file_name: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/core-protocol/fixtures/dbml-import")
        .join(file_name)
}

fn fixture_text(file_name: &str) -> String {
    let path = fixture_path(file_name);
    fs::read_to_string(&path)
        .unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

fn import_dbml(text: String, dialect: Option<Dialect>) -> ParsedImport {
    let mut parse = DbmlImporter
        .start(ImportInput {
            text,
            bytes: Vec::new(),
            dialect,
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

// AC: IM-09.1
// AC: IM-09.2
// AC: IM-09.3
// AC: IM-09.4
// AC: IM-09.5
// AC: IM-09.6
#[test]
fn every_text_is_imported_as_its_fixture_says() {
    let cases: Vec<Value> =
        serde_json::from_str(&fixture_text("cases.json")).expect("the list of cases");
    for case in &cases {
        let name = case["name"].as_str().expect("a name");
        let dialect: Option<Dialect> =
            serde_json::from_value(case["dialect"].clone()).expect("a dialect or null");
        let text = fixture_text(&format!("{name}.dbml"));
        let mut parsed = import_dbml(text.clone(), dialect);
        // The fixture does not hold the text a second time.
        assert_eq!(parsed.dbml_text.take(), Some(text), "the text of {name}");
        assert_eq!(parsed.stats(0), case["counts"], "the counts of {name}");
        let file_name = format!("{name}.json");
        if std::env::var_os(WRITE_VARIABLE).is_some() {
            let text = serde_json::to_string_pretty(&json!(parsed)).expect("JSON");
            fs::write(fixture_path(&file_name), text).expect("the fixture is written");
        } else {
            let expected: ParsedImport =
                serde_json::from_str(&fixture_text(&file_name)).expect("a parsed import");
            assert_eq!(parsed, expected, "{name}");
        }
    }
    let text_files = fs::read_dir(fixture_path(""))
        .expect("the fixture folder")
        .filter_map(Result::ok)
        .filter(|entry| entry.path().extension().is_some_and(|end| end == "dbml"));
    assert_eq!(text_files.count(), cases.len(), "every text has its case");
}

/// Files others published, with their license beside them, and what was counted in each text line
/// by line without a grammar: tables, columns, relationships, enums, enum values and indexes.
const PUBLISHED_FILES: [(&str, Dialect, [usize; 6]); 3] = [
    ("vaahcms", Dialect::Mysql, [27, 411, 62, 0, 0, 170]),
    ("identity-wallet", Dialect::Sqlite, [30, 299, 22, 0, 0, 4]),
    ("examforge", Dialect::Mysql, [15, 122, 18, 8, 30, 24]),
];

// AC: IM-09.1
#[test]
fn published_files_are_imported_whole() {
    for (name, dialect, counts) in PUBLISHED_FILES {
        let text = fixture_text(&format!("published/{name}/schema.dbml"));
        let parsed = import_dbml(text, None);
        let schema = &parsed.schema;
        let columns = schema.tables.iter().map(|table| table.columns.len());
        let indexes = schema.tables.iter().map(|table| table.indexes.len());
        let enum_values = schema.enums.iter().map(|found| found.values.len());
        let imported_counts = [
            schema.tables.len(),
            columns.sum(),
            schema.relationships.len(),
            schema.enums.len(),
            enum_values.sum(),
            indexes.sum(),
        ];
        assert_eq!(imported_counts, counts, "{name}");
        assert_eq!(parsed.dialect, dialect, "{name}");
        assert_eq!(
            (parsed.warnings, parsed.skipped),
            (vec![], vec![]),
            "{name}"
        );
    }
}

// AC: IM-09.7
#[test]
fn the_text_is_read_in_steps() {
    let mut parse = DbmlImporter
        .start(ImportInput {
            text: "Table a {\n  id int\n}\n".to_owned(),
            bytes: Vec::new(),
            dialect: None,
            diagram_dialect: None,
            failed_statements: Vec::new(),
        })
        .expect("this build reads the format");
    let mut environment = StoppedClock;
    let mut steps = Vec::new();
    while let Ok(ImportStep::Working { done, total }) =
        parse.advance(&mut WorkSlice::new(&mut environment))
    {
        steps.push((done, total));
    }
    assert_eq!(steps, [(1, 3), (2, 3)]);
}
