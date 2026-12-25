//! Detection of DBML among the other formats (IM-02.1), and what a text becomes on the canvas
//! (IM-09). `tests/dbml_import.rs` has the parsed objects and the log.

use std::path::{Path, PathBuf};

use serde_json::{Value, json};

use crate::dbml::round_trip_tests::{as_dbml_can_say, first_difference, schema_in_json};
use crate::geometry::{IndexEntries, ViewOptions};
use crate::import::detect_importer;
use crate::import::links_to_diagram_tests::Canvas;
use crate::model::{Diagram, Dialect, Table};
use crate::tools::tidy_layout::{GROUP_HEADER_HEIGHT, GROUP_PADDING};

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

/// Texts of the shared fixtures, by file name.
fn import_fixtures() -> Vec<(String, String)> {
    fixtures_in(
        "../../packages/core-protocol/fixtures/dbml-import",
        &["dbml"],
    )
    .into_iter()
    .map(|(path, text)| (path.display().to_string(), text))
    .collect()
}

/// A canvas with an empty diagram of this dialect.
fn empty_canvas(dialect: &str) -> Canvas {
    let mut canvas = Canvas::without_diagram();
    canvas.call("new", json!({ "name": "Shop", "dialect": dialect }));
    canvas
}

fn parse_dbml(canvas: &mut Canvas, text: &str) -> Value {
    canvas.call(
        "import.parse",
        json!({ "bytes": { "$bytes": text.as_bytes() }, "format": "dbml" }),
    )
}

/// The edges of a drawn object.
#[derive(Debug)]
struct DrawnBox {
    id: String,
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
}

impl DrawnBox {
    fn meets(&self, other: &Self) -> bool {
        self.left < other.right
            && other.left < self.right
            && self.top < other.bottom
            && other.top < self.bottom
    }
}

/// What the canvas draws: the tables, the notes and the frames of the groups, which are drawn
/// around their tables.
fn drawn_boxes(
    diagram: &Diagram,
    view: ViewOptions,
) -> (Vec<DrawnBox>, Vec<DrawnBox>, Vec<DrawnBox>) {
    let entries = IndexEntries::new(diagram, view);
    let box_of = |id: &String| {
        let entry = entries.entry_for(id).expect("an index entry");
        DrawnBox {
            id: id.clone(),
            left: entry.x,
            top: entry.y,
            right: entry.x + entry.w,
            bottom: entry.y + entry.h,
        }
    };
    let schema = &diagram.schema;
    let tables: Vec<DrawnBox> = schema
        .tables
        .iter()
        .map(|table| box_of(&table.id))
        .collect();
    let notes = schema.notes.iter().map(|note| box_of(&note.id)).collect();
    let frames = schema.groups.iter().map(|group| {
        let is_member = |table: &&Table| table.group_id.as_ref() == Some(&group.id);
        let members: Vec<DrawnBox> = schema
            .tables
            .iter()
            .filter(is_member)
            .map(|table| box_of(&table.id))
            .collect();
        if members.is_empty() {
            return box_of(&group.id);
        }
        let edge = |of: fn(&DrawnBox) -> f64, pick: fn(f64, f64) -> f64| {
            members.iter().map(of).reduce(pick).expect("a member")
        };
        DrawnBox {
            id: group.id.clone(),
            left: edge(|table| table.left, f64::min) - GROUP_PADDING,
            top: edge(|table| table.top, f64::min) - GROUP_PADDING - GROUP_HEADER_HEIGHT,
            right: edge(|table| table.right, f64::max) + GROUP_PADDING,
            bottom: edge(|table| table.bottom, f64::max) + GROUP_PADDING,
        }
    });
    (tables, notes, frames.collect())
}

/// Whether this is the id of a group without tables.
fn is_empty_group(diagram: &Diagram, id: &str) -> bool {
    let schema = &diagram.schema;
    let mut tables = schema.tables.iter();
    schema.groups.iter().any(|group| group.id == id)
        && !tables.any(|table| table.group_id.as_deref() == Some(id))
}

/// Ten groups of three tables, tables without a group, comments that make them taller, and more
/// notes than fit below one column.
fn text_with_many_groups() -> String {
    let mut text = String::new();
    for number in 0..40 {
        text.push_str(&format!(
            "Table table_{number} [note: 'A comment'] {{\n  id int [pk, note: 'The key']\n"
        ));
        for column in 0..number % 7 {
            text.push_str(&format!("  column_{column} int [note: 'Another line']\n"));
        }
        if number > 3 {
            text.push_str(&format!("  parent int [ref: > table_{}.id]\n", number / 3));
        }
        text.push_str("}\n");
    }
    for group in 0..10 {
        text.push_str(&format!(
            "TableGroup group_{group} {{\n  table_{group}\n  table_{}\n  table_{}\n}}\n",
            group + 10,
            group + 20,
        ));
    }
    text.push_str("TableGroup empty_one {\n}\nTableGroup empty_two {\n}\n");
    for number in 0..9 {
        text.push_str(&format!("Note note_{number} {{\n  'Text'\n}}\n"));
    }
    text
}

// AC: IM-09.5
#[test]
fn a_group_holds_only_its_tables_and_the_notes_are_free_of_everything() {
    let only_notes = "Note a {\n  'x'\n}\nNote b {\n  'y'\n}\nTableGroup c {\n}\n";
    let mut texts = import_fixtures();
    texts.push(("many groups".to_string(), text_with_many_groups()));
    texts.push(("only notes".to_string(), only_notes.to_string()));
    for show_comments in [false, true] {
        for (name, text) in &texts {
            let mut canvas = empty_canvas("postgresql");
            canvas.call("view.set", json!({ "show_comments": show_comments }));
            let parsed = parse_dbml(&mut canvas, text);
            canvas.apply_import(&parsed, &json!("keep_both"));
            let diagram = canvas.diagram();
            let (tables, notes, frames) = drawn_boxes(&diagram, ViewOptions { show_comments });
            for (index, frame) in frames.iter().enumerate() {
                let strangers = diagram.schema.tables.iter().zip(&tables);
                for (table, table_box) in strangers {
                    if table.group_id.as_ref() != Some(&frame.id) {
                        assert!(!frame.meets(table_box), "{name}: {frame:?} {table_box:?}");
                    }
                }
                for other in &frames[index + 1..] {
                    assert!(!frame.meets(other), "{name}: {frame:?} {other:?}");
                }
            }
            for (index, note) in notes.iter().enumerate() {
                for above in tables.iter().chain(&frames) {
                    let is_free_to_be_lower = is_empty_group(&diagram, &above.id);
                    assert!(
                        is_free_to_be_lower || above.bottom < note.top,
                        "{name}: {note:?}"
                    );
                }
                let others = tables.iter().chain(&frames).chain(&notes[index + 1..]);
                for other in others {
                    assert!(!note.meets(other), "{name}: {note:?} {other:?}");
                }
            }
        }
    }
}

// AC: IM-09.3
#[test]
fn a_schema_stays_in_the_diagram_in_a_dialect_without_schemas() {
    let text = "Table core.users {\n  id int [pk]\n}\nTable public.posts {\n  id int [pk]\n}\n";
    for dialect in ["mysql", "sqlite", "postgresql"] {
        let mut canvas = empty_canvas(dialect);
        let parsed = parse_dbml(&mut canvas, text);
        assert_eq!(parsed["warnings"], json!([]), "{dialect}");
        canvas.apply_import(&parsed, &json!("keep_both"));
        let schema = canvas.diagram().schema;
        assert_eq!(schema.schemas.len(), 1);
        assert_eq!(schema.schemas[0].name, "core");
        assert_eq!(
            schema.tables[0].schema_id.as_ref(),
            Some(&schema.schemas[0].id)
        );
        assert_eq!(schema.tables[1].schema_id, None);
    }
}

// AC: IM-09.5
#[test]
fn the_dialect_is_the_diagrams_and_without_one_what_the_project_names() {
    let text_for = |database_type: &str| {
        format!(
            "Project shop {{\n  database_type: '{database_type}'\n}}\nTable a {{\n  id int\n}}\n"
        )
    };
    let mut canvas = empty_canvas("mysql");
    let parsed = parse_dbml(&mut canvas, &text_for("PostgreSQL"));
    assert_eq!(parsed["dialect"], "mysql");
    assert_eq!(
        parsed["warnings"],
        json!([{
            "line": 2,
            "message": "This diagram is MySQL. Change the dialect in Diagram settings.",
        }])
    );
    for (database_type, dialect) in [
        ("PostgreSQL", Dialect::Postgresql),
        ("postgres 16", Dialect::Postgresql),
        ("SQL Server", Dialect::Sqlserver),
        ("SQLite", Dialect::Sqlite),
        ("MariaDB", Dialect::Mariadb),
        ("Oracle", Dialect::Mysql),
    ] {
        let mut canvas = Canvas::without_diagram();
        let text = text_for(database_type);
        canvas.call("open", json!({ "bytes": { "$bytes": text.as_bytes() } }));
        assert_eq!(canvas.diagram().dialect, dialect, "{database_type}");
    }
}

// AC: IM-09.6
#[test]
fn the_name_and_the_note_of_a_project_are_not_applied() {
    let mut canvas = empty_canvas("mysql");
    let before = canvas.diagram();
    let text = "Project other {\n  Note: 'About it'\n}\nTable a {\n  id int\n}\n";
    let parsed = parse_dbml(&mut canvas, text);
    canvas.apply_import(&parsed, &json!("keep_both"));
    let after = canvas.diagram();
    assert_eq!(
        (after.name, after.description, after.dialect),
        (before.name, before.description, before.dialect)
    );
}

/// The response to the import of `text`, which can be a failure. A refused text leaves the diagram
/// as it was.
fn import_response(text: &str) -> Value {
    let mut canvas = empty_canvas("postgresql");
    let before = canvas.diagram();
    let response = canvas.respond(
        "import.parse",
        json!({ "bytes": { "$bytes": text.as_bytes() }, "format": "dbml" }),
    );
    assert_eq!(canvas.diagram(), before);
    response
}

// AC: IM-09.7
#[test]
fn a_text_with_a_syntax_error_is_refused_at_the_first_one() {
    for (text, line, column, message) in [
        (
            "Table users {\n  id int\n  name\n}\nTable posts {\n  ]\n}\n",
            3,
            3,
            "Column \"name\" needs a type, for example \"name text\".",
        ),
        // The block's own mistake is found last and stands first.
        (
            "Table users {\n  id int\n  name\n  age int\n",
            1,
            1,
            "Table users has no closing }.",
        ),
        // Columns count in UTF-16 units, and a Windows line end is one line end.
        (
            "Table a {\r\n  id int [note: '\u{1f642}', default: 'x]\r\n}\r\n",
            2,
            32,
            "This text has no closing quote (').",
        ),
        (
            "Tabel users {\n  id int\n}\n",
            1,
            1,
            "\"Tabel\" is no block DBML knows. Did you mean \"Table\"?",
        ),
    ] {
        let response = import_response(text);
        assert_eq!(response["ok"], false, "{text}");
        let expected = json!({
            "code": "parse_error",
            "message": format!("Line {line}, column {column}: {message}"),
            "details": { "line": line, "column": column },
        });
        assert_eq!(response["error"], expected, "{text}");
    }
}

// AC: IM-09.7
#[test]
fn only_mistakes_of_the_grammar_refuse_a_text() {
    let mut logged_files = Vec::new();
    for (path, text) in fixtures_in("src/dbml/fixtures", &["dbml"]) {
        let file_name = path.file_name().and_then(|name| name.to_str());
        let file_name = file_name.expect("a UTF-8 name");
        if !file_name.starts_with("invalid-") {
            continue;
        }
        let response = import_response(&text);
        if response["ok"] == true {
            assert_ne!(response["result"]["warnings"], json!([]), "{file_name}");
            logged_files.push(file_name.to_owned());
        } else {
            let details = &response["error"]["details"];
            assert!(details["line"].is_u64() && details["column"].is_u64());
        }
    }
    logged_files.sort();
    assert_eq!(
        logged_files,
        [
            "invalid-duplicate-column.dbml",
            "invalid-duplicate-table.dbml",
            "invalid-ref-missing-column.dbml",
            "invalid-ref-missing-table.dbml",
            "invalid-unknown-setting.dbml",
        ]
    );
}

// AC: CM-10.3
#[test]
fn our_own_dbml_files_come_back_as_they_were() {
    let mut text_count = 0;
    for (path, fixture) in fixtures_in("../../packages/core-protocol/fixtures/export", &["json"]) {
        let entries: Value = serde_json::from_str(&fixture).expect("JSON");
        let entries = entries.as_array().map(Vec::as_slice).unwrap_or_default();
        for entry in entries.iter().filter(|entry| entry["format"] == "dbml") {
            let whole_diagram = entries
                .iter()
                .find(|other| other["format"] == "json" && other["scope"] == "all")
                .and_then(|other| other["text"].as_str())
                .expect("the whole diagram");
            // Our own file of the same scope has also what DBML cannot say.
            let mut source = Canvas::open(whole_diagram);
            // This one has unsigned columns, which only MySQL and MariaDB read.
            let dialect = if path.ends_with("every-field.json") {
                Dialect::Mysql
            } else {
                source.diagram().dialect
            };
            let exported = source.call(
                "export",
                json!({ "format": "json", "scope": entry["scope"], "options": {} }),
            );
            let exported = exported["bytes"]["$bytes"].as_str().expect("a text");

            let mut canvas = Canvas::without_diagram();
            canvas.call("new", json!({ "name": "Empty", "dialect": dialect }));
            let parsed = parse_dbml(&mut canvas, entry["text"].as_str().expect("a text"));
            canvas.apply_import(&parsed, &json!("keep_both"));
            // `as_dbml_can_say` is the one list of what a diagram has and DBML cannot say.
            let expected = as_dbml_can_say(schema_in_json(exported));
            let difference = first_difference(&canvas.diagram().schema, &expected);
            assert_eq!(difference, None, "{} {}", path.display(), entry["scope"]);
            text_count += 1;
        }
    }
    assert_eq!(text_count, 6);
}

// AC: IM-09.7
#[test]
fn a_chain_of_tables_longer_than_the_call_stack_is_imported() {
    let table_count = 5_000;
    let mut text = String::from("Note about {\n  'A chain'\n}\n");
    for number in 0..table_count {
        let next = number + 1;
        text.push_str(&format!(
            "Table t{number} {{\n  id int [pk, ref: > t{next}.id]\n}}\n"
        ));
    }
    text.push_str(&format!("Table t{table_count} {{\n  id int [pk]\n}}\n"));
    let mut canvas = empty_canvas("postgresql");
    let parsed = parse_dbml(&mut canvas, &text);
    canvas.apply_import(&parsed, &json!("keep_both"));
    let schema = canvas.diagram().schema;
    assert_eq!(schema.tables.len(), table_count + 1);
    assert_eq!(schema.relationships.len(), table_count);
}

// AC: IM-09.7
#[test]
fn only_the_first_thousand_missing_names_get_a_suggestion() {
    let mut text = String::from("Table users {\n  id int\n}\n");
    for _ in 0..1_001 {
        text.push_str("Ref: users.idd > users.id\n");
    }
    let response = import_response(&text);
    let warnings = response["result"]["warnings"].as_array().expect("a list");
    assert_eq!(warnings.len(), 1_001);
    let sentence = "Table \"users\" has no column \"idd\".";
    assert_eq!(
        warnings[999]["message"],
        format!("{sentence} Did you mean \"id\"?")
    );
    assert_eq!(warnings[1_000]["message"], sentence);
}

/// A canvas with a group `Sales` around `orders` and an enum `status`.
fn canvas_with_a_group() -> Canvas {
    let mut canvas = empty_canvas("postgresql");
    let text = "Enum status {\n  open\n}\nTable orders {\n  id int [pk]\n  state status\n}\nTableGroup Sales {\n  orders\n}\n";
    let parsed = parse_dbml(&mut canvas, text);
    canvas.apply_import(&parsed, &json!("keep_both"));
    canvas
}

/// Another text with a group and an enum of those names.
const TEXT_WITH_A_TAKEN_GROUP: &str = "Enum status {\n  open\n}\nTable invoices {\n  id int [pk]\n  state status\n}\nTableGroup sales {\n  invoices\n}\n";

/// Each group with the names of its tables.
fn groups_with_tables(diagram: &Diagram) -> Vec<(String, Vec<String>)> {
    let groups = diagram.schema.groups.iter();
    groups
        .map(|group| {
            let tables = diagram.schema.tables.iter();
            let names = tables
                .filter(|table| table.group_id.as_ref() == Some(&group.id))
                .map(|table| table.name.clone());
            (group.name.clone(), names.collect())
        })
        .collect()
}

fn named_group(group_name: &str, table_name: &str) -> (String, Vec<String>) {
    (group_name.to_string(), vec![table_name.to_string()])
}

// AC: IM-11.2
#[test]
fn a_group_of_a_text_whose_name_is_taken_is_a_clash_and_keep_both_renames_it() {
    let mut canvas = canvas_with_a_group();
    let before = canvas.content();
    let parsed = parse_dbml(&mut canvas, TEXT_WITH_A_TAKEN_GROUP);
    assert_eq!(parsed["conflicts"], json!([]));
    assert_eq!(parsed["conflicting_groups"], json!(["sales"]));
    assert_eq!(parsed["conflicting_enums"], json!([]));
    canvas.apply_import(&parsed, &json!("keep_both"));
    let diagram = canvas.diagram();
    assert_eq!(
        groups_with_tables(&diagram),
        [
            named_group("Sales", "orders"),
            named_group("sales_copy", "invoices")
        ]
    );
    // The enum of the text joins the one with its name, as without a clash.
    assert_eq!(diagram.schema.enums.len(), 1);
    let imported = canvas.content();
    canvas.call("undo", json!({}));
    assert_eq!(canvas.content(), before);
    canvas.call("redo", json!({}));
    assert_eq!(canvas.content(), imported);
}

// AC: IM-11.2
#[test]
fn override_puts_the_group_of_a_text_in_place_of_the_one_with_its_name() {
    let mut canvas = canvas_with_a_group();
    let parsed = parse_dbml(&mut canvas, TEXT_WITH_A_TAKEN_GROUP);
    canvas.apply_import(&parsed, &json!("override"));
    let diagram = canvas.diagram();
    assert_eq!(
        groups_with_tables(&diagram),
        [named_group("sales", "invoices")]
    );
    assert_eq!(diagram.schema.tables.len(), 2);
    assert_eq!(diagram.schema.enums.len(), 1);
}

// AC: IM-11.2
#[test]
fn a_text_without_groups_asks_nothing_new() {
    let mut canvas = canvas_with_a_group();
    let text = "Enum status {\n  open\n}\nTable invoices {\n  id int [pk]\n}\n";
    let parsed = parse_dbml(&mut canvas, text);
    for clashes in ["conflicts", "conflicting_groups", "conflicting_enums"] {
        assert_eq!(parsed[clashes], json!([]), "{clashes}");
    }
}
