//! Detection of DBML among the other formats (IM-02.1), and the tables of a text (IM-09.1).

use std::path::{Path, PathBuf};

use serde_json::json;

use crate::import::detect_importer;
use crate::import::links_to_diagram_tests::Canvas;

fn detected_format(text: &str) -> Option<&'static str> {
    detect_importer(text).map(|importer| importer.format())
}

/// Every file below `folder` with one of these extensions.
fn files_below(folder: &Path, extensions: &[&str]) -> Vec<PathBuf> {
    let mut files = Vec::new();
    for entry in std::fs::read_dir(folder).expect("a folder") {
        let path = entry.expect("an entry").path();
        if path.is_dir() {
            files.extend(files_below(&path, extensions));
        } else if path
            .extension()
            .and_then(|extension| extension.to_str())
            .is_some_and(|extension| extensions.contains(&extension))
        {
            files.push(path);
        }
    }
    files
}

fn fixtures_in(folder: &str, extensions: &[&str]) -> Vec<(PathBuf, String)> {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join(folder);
    let files = files_below(&folder, extensions);
    assert!(!files.is_empty(), "no fixtures in {}", folder.display());
    files
        .into_iter()
        .map(|path| {
            let bytes = std::fs::read(&path).expect("a fixture");
            (path, crate::import::text_of(&bytes))
        })
        .collect()
}

/// Fixtures of the reader's tokens alone, without any block.
const FIXTURES_WITHOUT_A_BLOCK: [&str; 4] = [
    "strings-closed-and-unclosed-windows.dbml",
    "numbers-windows.dbml",
    "names-starting-with-digits.dbml",
    "escape-sequences.dbml",
];

// AC: IM-02.1
#[test]
fn every_dbml_fixture_with_a_block_is_detected_as_dbml() {
    let missed: Vec<PathBuf> = fixtures_in("src/dbml", &["dbml"])
        .into_iter()
        .filter(|(path, _)| {
            !FIXTURES_WITHOUT_A_BLOCK
                .iter()
                .any(|file_name| path.ends_with(file_name))
        })
        .filter(|(_, text)| detected_format(text) != Some("dbml"))
        .map(|(path, _)| path)
        .collect();
    assert_eq!(missed, Vec::<PathBuf>::new());
}

// AC: IM-02.1
#[test]
fn no_fixture_of_another_format_is_detected_as_dbml() {
    let mistaken: Vec<PathBuf> = fixtures_in(
        "../../packages/core-protocol/fixtures",
        &["sql", "rb", "json"],
    )
    .into_iter()
    .filter(|(_, text)| detected_format(text) == Some("dbml"))
    .map(|(path, _)| path)
    .collect();
    assert_eq!(mistaken, Vec::<PathBuf>::new());
}

// AC: IM-02.1
#[test]
fn a_block_after_comments_strings_or_other_lines_is_dbml() {
    for text in [
        "Table users {\n  id int\n}",
        "  TABLE \"my users\" as U [headercolor: #fff, note: 'a } {'] {",
        "Table core.users // the people\n{\n",
        "// don't\nEnum status {\n",
        "Ref: posts.user_id > users.id",
        "ref author [delete: cascade]: posts.user_id > users.id",
        "Ref {\n  posts.user_id > users.id\n}",
        "Project {\n  Note: 'Shop'\n}",
        "/* a */ TableGroup sales {",
        "Note reminder {\n  'Ask'\n}",
        "---\ntitle: Bob's shop\n---\nTable users {\n",
        "\r\nuse * from './base'\r\nTable a {\r\n",
    ] {
        assert_eq!(detected_format(text), Some("dbml"), "{text}");
    }
}

// AC: IM-02.1
#[test]
fn a_block_inside_a_comment_or_string_and_a_table_in_sql_are_not_dbml() {
    for text in [
        "CREATE TABLE a (id int COMMENT 'x\nTable users {\n');",
        "-- don't\nCREATE TABLE a (\n  note text DEFAULT 'x\nTable users {\n'\n);",
        "# don't\nCREATE TABLE a (note text DEFAULT 'x\nTable users {\n');",
        "/*\nTable users {\n*/\nCREATE TABLE a (id int);",
        "ALTER\nTABLE users ADD COLUMN settings json DEFAULT ('{}');",
        "CREATE\nTABLE a (id int);",
    ] {
        assert_eq!(detected_format(text), Some("sql"), "{text}");
    }
    for text in [
        "Tables {",
        "Table {",
        "Table_a b {",
        "Table: users",
        "Table of the things we sell {",
        "Enum 'never closed {",
        "Table",
        "Table é",
    ] {
        assert_eq!(detected_format(text), None, "{text}");
    }
}

// AC: IM-09.1
#[test]
fn the_tables_of_a_text_are_imported_in_the_dialect_of_the_diagram() {
    let text = "Table users {
  id int [pk]
  name varchar(80) [not null]
}

Table posts {
  id int [pk]
  user_id int [ref: > users.id]
}

TableGroup blog {
  users
}

Note reminder {
  'Ask about refunds'
}
";
    let mut canvas = Canvas::without_diagram();
    canvas.call("new", json!({ "name": "Shop", "dialect": "postgresql" }));
    let parsed = canvas.call(
        "import.parse",
        json!({ "bytes": { "$bytes": text.as_bytes() } }),
    );
    assert_eq!(parsed["format"], "dbml");
    assert_eq!(parsed["dialect"], "postgresql");
    assert_eq!(parsed["stats"]["tables"], 2);
    assert_eq!(parsed["stats"]["columns"], 4);
    canvas.apply_import(&parsed, &json!("keep_both"));
    let diagram = canvas.diagram();
    let names: Vec<&str> = diagram
        .schema
        .tables
        .iter()
        .map(|table| table.name.as_str())
        .collect();
    assert_eq!(names, ["users", "posts"]);
    let places: Vec<_> = diagram
        .schema
        .tables
        .iter()
        .map(|table| diagram.layout.tables[&table.id].x)
        .collect();
    assert_ne!(places[0], places[1]);
}
