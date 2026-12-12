//! Fixture files shared by the file format tests (`packages/file-format/fixtures/`).

use std::fs;
use std::path::{Path, PathBuf};

fn fixtures_folder(folder: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../packages/file-format/fixtures")
        .join(folder)
}

/// The bytes of one fixture, such as `fixture_bytes("valid", "blog.dbts.json")`.
pub fn fixture_bytes(folder: &str, name: &str) -> Vec<u8> {
    let path = fixtures_folder(folder).join(name);
    fs::read(&path).unwrap_or_else(|error| panic!("{} can be read: {error}", path.display()))
}

/// The text of one fixture.
pub fn fixture_text(folder: &str, name: &str) -> String {
    String::from_utf8(fixture_bytes(folder, name)).expect("a text fixture is UTF-8")
}

/// The file names in one fixture folder, sorted.
pub fn fixture_names(folder: &str) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(fixtures_folder(folder))
        .unwrap_or_else(|error| panic!("the {folder} fixtures can be listed: {error}"))
        .map(|entry| {
            entry
                .expect("a fixture folder entry")
                .file_name()
                .to_string_lossy()
                .into_owned()
        })
        .filter(|name| name.ends_with(".json"))
        .collect();
    names.sort();
    names
}
