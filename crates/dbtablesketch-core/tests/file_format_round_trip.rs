//! Every valid fixture of the file format (`packages/file-format/fixtures/valid/`) reads into the
//! model and writes back as it was.

use std::fs;
use std::path::{Path, PathBuf};

use dbtablesketch_core::file_format::{read_document, write_document};
use serde_json::Value;

fn valid_fixture_paths() -> Vec<PathBuf> {
    let fixtures_folder = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/file-format/fixtures/valid")
        .canonicalize()
        .expect("the valid fixtures folder exists");
    let mut paths: Vec<PathBuf> = fs::read_dir(&fixtures_folder)
        .expect("the valid fixtures folder can be listed")
        .map(|entry| entry.expect("a fixture folder entry").path())
        .filter(|path| path.to_string_lossy().ends_with(".dbts.json"))
        .collect();
    paths.sort();
    paths
}

// AC: CR-03.1
#[test]
fn every_valid_fixture_round_trips() {
    let paths = valid_fixture_paths();
    assert!(
        paths.len() >= 3,
        "found the valid fixtures (empty, blog, every-field), not {paths:?}"
    );
    for path in paths {
        let fixture_name = path.file_name().unwrap().to_string_lossy().into_owned();
        let fixture_text = fs::read_to_string(&path).expect("a fixture is UTF-8 text");

        let read_result = read_document(fixture_text.as_bytes())
            .unwrap_or_else(|problem| panic!("{fixture_name} reads: {problem}"));
        assert!(
            !read_result.is_read_only
                && read_result.upgraded_from.is_none()
                && read_result.warnings.is_empty(),
            "{fixture_name} reads as the current version, without warnings"
        );
        let diagram = read_result.diagram;
        let written_text = write_document(&diagram);

        let fixture_value: Value = serde_json::from_str(&fixture_text).unwrap();
        let written_value: Value = serde_json::from_str(&written_text).unwrap();
        assert_eq!(
            written_value, fixture_value,
            "{fixture_name} writes back equal as a JSON value"
        );
        // The valid fixtures are the TypeScript writer's exact output (fixtures/README.md).
        assert_eq!(
            written_text, fixture_text,
            "{fixture_name} writes back byte for byte"
        );
    }
}
