//! Imports beside the code: into a diagram that has some (CM-09.1), as a new diagram (CM-09.2) and
//! from an exported text back (CM-10.3); and the layout of a text through its request (CM-08.1).

use std::path::Path;

use serde_json::{Value, json};

use super::tests::{Editor, SHOP, answer_in, events_of, result_of};
use crate::dbml::round_trip_tests::{as_dbml_can_say, first_difference, schema_in_json};
use crate::dbml::write_dbml;
use crate::file_format::{read_document, write_document};
use crate::model::{Diagram, Dialect};
use crate::protocol::Bytes;

fn packages() -> std::path::PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packages")
}

/// The text in the `bytes` of an answer.
fn text_in(answer: &Value) -> String {
    let bytes = Bytes::from_json(&answer["bytes"]).expect("bytes");
    String::from_utf8(bytes.0).expect("UTF-8")
}

/// The shop with comments in every place, and white space of its own.
fn shop_with_comments() -> String {
    let text = SHOP.replace(
        "Table orders {",
        "/* Orders */ Table   orders { // open ones",
    );
    format!("{text}\n\n\n   // The end")
}

fn parse_import(editor: &mut Editor, format: &str, text: &str) -> Value {
    let payload = json!({ "bytes": { "$bytes": text.as_bytes() }, "format": format });
    editor.call("import.parse", payload)
}

/// Imports `text` and makes the edits of the code it caused.
fn import(editor: &mut Editor, format: &str, text: &str) -> Vec<Value> {
    let parsed = parse_import(editor, format, text);
    let payload = json!({ "import_id": parsed["import_id"], "on_conflict": "keep_both" });
    let messages = editor.send("import.apply", payload);
    result_of(answer_in(&messages));
    editor.take_edits(&messages);
    messages
}

// AC: CM-09.1
#[test]
fn an_import_of_every_format_adds_its_blocks_and_leaves_the_code_as_it_was() {
    let sql = "CREATE TYPE mood AS ENUM ('good', 'bad');
CREATE TABLE feedback (id int PRIMARY KEY, mood mood NOT NULL,
  order_id int REFERENCES orders (id));
COMMENT ON TABLE feedback IS 'What they say';";
    let rails = "ActiveRecord::Schema[7.1].define(version: 1) do
  create_table \"feedback\", force: :cascade do |t|
    t.string \"title\", null: false
    t.index [\"title\"], name: \"by_title\"
  end
end";
    let own_file =
        std::fs::read_to_string(packages().join("file-format/fixtures/valid/blog.dbts.json"));
    let own_file = own_file.expect("the blog");
    let dbml = "// Of the import\nTable feedback {\n  id int\n}\nTableGroup new { feedback }";
    let formats = [
        ("sql", sql),
        ("rails", rails),
        ("dbtablesketch", &own_file),
        ("dbml", dbml),
    ];
    for (format, text) in formats {
        for is_outside in [false, true] {
            let mut editor = Editor::with_text(is_outside, &shop_with_comments());
            let messages = import(&mut editor, format, text);
            let edits = events_of(&messages, "dbml.edits");
            assert_eq!(edits.len(), 1, "{format}: one step");
            for change in edits[0]["changes"].as_array().expect("changes") {
                assert_eq!(change["from"], change["to"], "{format}: only new text");
            }
            assert!(
                events_of(&messages, "dbml.rewritten").is_empty(),
                "{format}"
            );
            editor.assert_text_is_the_diagram(format);
            // The new blocks are the writer's.
            let diagram = editor.diagram();
            let written = write_dbml(&diagram.schema);
            for table in &diagram.schema.tables[2..] {
                let block = written
                    .split("\n\n")
                    .find(|block| block.contains(&format!("Table {} ", table.name)));
                let header = block
                    .and_then(|block| block.lines().next())
                    .expect("a block");
                assert!(editor.text.contains(header), "{format}\n{}", editor.text);
            }
            assert!(diagram.schema.tables.len() > 2, "{format}");
            assert!(!editor.text.contains("Of the import"));

            let messages = editor.send("undo", json!({}));
            editor.take_edits(&messages);
            assert_eq!(editor.text, shop_with_comments(), "{format}");
        }
    }
}

// AC: CM-09.1
#[test]
fn imported_objects_stand_where_new_blocks_do() {
    let mut editor = Editor::with_text(false, &shop_with_comments());
    import(
        &mut editor,
        "sql",
        "CREATE TABLE feedback (id int PRIMARY KEY, order_id int REFERENCES orders (id));",
    );
    let table = "\n\nTable feedback {\n  id int [pk, not null]\n  order_id int [null]\n}";
    let expected = shop_with_comments()
        .replace(
            "  customer_id int\n}",
            &format!("  customer_id int\n}}{table}"),
        )
        .replace(
            "> customers.id\n",
            "> customers.id\nRef: feedback.order_id ?> orders.id\n",
        );
    assert_eq!(editor.text, expected);
}

/// Every DBML text of the fixtures that can be imported, with its name.
fn dbml_texts() -> Vec<(String, String)> {
    let folders = [
        Path::new(env!("CARGO_MANIFEST_DIR")).join("src/dbml/fixtures"),
        Path::new(env!("CARGO_MANIFEST_DIR")).join("src/dbml/fixtures/dbml-core"),
        packages().join("core-protocol/fixtures/dbml-import"),
    ];
    let mut texts = Vec::new();
    for folder in folders {
        for entry in std::fs::read_dir(folder).expect("a folder of fixtures") {
            let path = entry.expect("a file").path();
            if path
                .extension()
                .is_some_and(|extension| extension == "dbml")
            {
                let text = std::fs::read_to_string(&path).expect("a UTF-8 fixture");
                texts.push((path.display().to_string(), text));
            }
        }
    }
    texts.sort();
    texts
}

/// The code of the diagram, which must be `text` and stay so.
fn assert_code_is(editor: &mut Editor, text: &str, name: &str) {
    assert_eq!(editor.diagram().dbml_text.as_deref(), Some(text), "{name}");
    let messages = editor.get();
    assert_eq!(editor.text, text, "{name}");
    assert!(events_of(&messages, "dbml.rewritten").is_empty(), "{name}");
    editor.finish();
    assert_eq!(editor.diagram().dbml_text.as_deref(), Some(text), "{name}");
}

// AC: CM-09.2
#[test]
fn a_dbml_text_opened_as_a_new_diagram_is_its_code_exactly() {
    let mut opened_count = 0;
    for (name, text) in dbml_texts() {
        let mut opened = Editor::new(false);
        let payload = json!({ "bytes": { "$bytes": text.as_bytes() }, "format": "dbml" });
        let messages = opened.send("open", payload);
        if answer_in(&messages)["ok"] == false {
            // Only a mistake in the grammar refuses it (IM-09.7).
            assert_eq!(
                answer_in(&messages)["error"]["code"],
                "parse_error",
                "{name}"
            );
            continue;
        }
        opened_count += 1;
        let text = text.trim_start_matches('\u{feff}');
        assert_code_is(&mut opened, text, &name);

        // A link reads its text into a diagram that was just made.
        let dialect = opened.diagram().dialect;
        let mut linked = Editor::new(true);
        linked.call("new", json!({ "name": "Link", "dialect": dialect }));
        import(&mut linked, "dbml", text);
        assert_code_is(&mut linked, text, &name);
        assert_eq!(
            first_difference(&linked.diagram().schema, &opened.diagram().schema),
            None,
            "{name}"
        );
        linked.step("undo");
        assert_eq!(linked.text, "", "{name}");
        assert!(linked.diagram().schema.tables.is_empty());
        linked.step("redo");
        assert_eq!(linked.text, text, "{name}");
    }
    assert!(opened_count > 60, "{opened_count} texts");
}

// AC: CM-09.2
#[test]
fn a_kept_import_is_saved_and_only_an_empty_diagram_takes_it() {
    let text = "// Mine\nTable a {\n  id int\n}\nTablePartial base {\n  x int\n}\n";
    let mut editor = Editor::new(false);
    import(&mut editor, "dbml", text);
    let saved = editor.call("serialize", json!({ "format": "dbtablesketch" }));
    let file = read_document(text_in(&saved).as_bytes()).expect("a file");
    assert_eq!(file.diagram.dbml_text.as_deref(), Some(text));

    // One with a comment of its own keeps that.
    let mut editor = Editor::with_text(false, "// Notes\n");
    import(&mut editor, "dbml", text);
    assert!(editor.text.starts_with("// Notes\n"));
    assert!(!editor.text.contains("Mine"));

    // Read as another dialect, the text would say other types.
    let mut editor = Editor::new(false);
    let payload =
        json!({ "bytes": { "$bytes": text.as_bytes() }, "format": "dbml", "dialect": "mysql" });
    let parsed = editor.call("import.parse", payload);
    let payload = json!({ "import_id": parsed["import_id"], "on_conflict": "keep_both" });
    editor.call("import.apply", payload);
    assert_eq!(editor.diagram().dbml_text, None);
}

// AC: CM-10.3
#[test]
fn an_exported_diagram_imported_again_has_the_same_schema() {
    let blank = Editor::new(false).diagram();
    let mut fixtures: Vec<(String, Diagram)> = Vec::new();
    let documents = Path::new(env!("CARGO_MANIFEST_DIR")).join("src/dbml/fixtures/documents");
    for entry in std::fs::read_dir(documents).expect("the documents") {
        let path = entry.expect("a document").path();
        let text = std::fs::read_to_string(&path).expect("a UTF-8 document");
        let diagram = Diagram {
            schema: schema_in_json(&text),
            ..blank.clone()
        };
        fixtures.push((path.display().to_string(), diagram));
    }
    let every_branch = include_str!("../dbml/every-branch-schema.json");
    let mut diagram = blank.clone();
    diagram.dialect = Dialect::Mysql;
    diagram.schema = schema_in_json(every_branch);
    fixtures.push(("every-branch".to_owned(), diagram));
    for name in ["blog", "every-field"] {
        let path = packages().join(format!("file-format/fixtures/valid/{name}.dbts.json"));
        let read = read_document(&std::fs::read(path).expect("a file"));
        let mut diagram = read.expect("a diagram").diagram;
        if name == "every-field" {
            // Its unsigned column is a type of MySQL.
            diagram.dialect = Dialect::Mysql;
        }
        fixtures.push((name.to_owned(), diagram));
    }
    for (name, mut diagram) in fixtures {
        // The model of a text has no places, and the export needs none.
        diagram.dbml_text = None;
        let mut source = Editor::new(false);
        source
            .core
            .state_for_tests()
            .replace_document(Some(crate::session::OpenDocument {
                diagram: diagram.clone(),
                is_read_only: false,
            }));
        let payload = json!({ "format": "dbml", "scope": "all", "options": {} });
        let exported = source.call("export", payload);
        let text = text_in(&exported);

        let mut target = Editor::new(false);
        target.call("new", json!({ "name": "Copy", "dialect": diagram.dialect }));
        import(&mut target, "dbml", &text);
        let sayable = as_dbml_can_say(diagram.schema);
        let difference = first_difference(&target.diagram().schema, &sayable);
        assert_eq!(difference, None, "{name}\n{text}");
        // The file keeps it too.
        let file = write_document(&target.diagram());
        assert!(read_document(file.as_bytes()).is_ok(), "{name}");
    }
}

/// Asks for the changes that lay the code out, with every message.
fn format(editor: &mut Editor) -> Vec<Value> {
    let editor_revision = editor.text_revision;
    editor.send("dbml.format", json!({ "editor_revision": editor_revision }))
}

// AC: CM-08.1
#[test]
fn a_layout_is_changes_for_the_editor_and_changes_nothing_itself() {
    for is_outside in [false, true] {
        let text = "Table  🛒 {id int[pk] // the 🛒\n\n\n\n  total   int}\n";
        let text = &text.replacen("🛒", "\"🛒\"", 1);
        let mut editor = Editor::with_text(is_outside, text);
        let before = editor.diagram();
        let messages = format(&mut editor);
        let answer = result_of(answer_in(&messages));
        assert_eq!(answer["text_revision"], json!(editor.text_revision));
        assert_eq!(editor.diagram(), before);

        let payload = json!({
            "changes": answer["changes"],
            "editor_revision": editor.text_revision,
        });
        let edited = editor.call("dbml.edit", payload);
        assert_eq!(edited["errors"], json!([]));
        assert_eq!(editor.diagram().schema, before.schema);
        editor.get();
        let expected = "Table \"🛒\" {\n  id int [pk] // the 🛒\n\n  total int\n}\n";
        assert_eq!(editor.text, expected);
        assert_eq!(
            result_of(answer_in(&format(&mut editor)))["changes"],
            json!([])
        );
        // The reader still has its last reading.
        let sent_schemas = editor.sent_schemas;
        assert_eq!(editor.replace("total", "sum")["errors"], json!([]));
        assert_eq!(editor.sent_schemas, sent_schemas);
    }
}

#[test]
fn a_text_with_a_mistake_or_another_revision_is_not_laid_out() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, SHOP);
        editor.replace("customers.id", "clients.id");
        let refused = answer_in(&format(&mut editor))["error"].clone();
        assert_eq!(refused["code"], "parse_error");
        assert_eq!(refused["message"], "Fix the errors to format the code.");
        editor.text_revision -= 1;
        let refused = answer_in(&format(&mut editor))["error"].clone();
        assert_eq!(refused["code"], "conflict");
        let refused = editor.send("dbml.format", json!({}));
        assert_eq!(answer_in(&refused)["error"]["code"], "invalid_request");
    }
}
