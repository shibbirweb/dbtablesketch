//! The comment on top of a code that was never edited (CM-14).

use serde_json::{Value, json};

use super::syntax_comment::SYNTAX_COMMENT;
use super::tests::{Editor, SHOP, answer_in, events_of, rename_table, result_of};
use crate::dbml::ReadText;
use crate::file_format::write_document;
use crate::model::{Dialect, IndexKind, Table};
use crate::protocol::Bytes;

const EVERY_DIALECT: [Dialect; 5] = [
    Dialect::Postgresql,
    Dialect::Mysql,
    Dialect::Mariadb,
    Dialect::Sqlite,
    Dialect::Sqlserver,
];

/// The comment without its comment signs.
fn examples() -> String {
    let lines = SYNTAX_COMMENT.lines().map(|line| {
        let example = line.strip_prefix("//").expect("a line of the comment");
        format!("{}\n", example.strip_prefix(' ').unwrap_or(example))
    });
    lines.collect()
}

fn read(text: String, dialect: Dialect) -> ReadText {
    let nothing = Editor::new(false).diagram().schema;
    let mut id_count = 0;
    ReadText::new(text, dialect, &nothing, &mut || {
        id_count += 1;
        format!("id-{id_count}")
    })
}

/// The shop as a file, never edited in code.
fn file_without_text() -> String {
    let mut diagram = Editor::with_text(false, SHOP).diagram();
    diagram.dbml_text = None;
    write_document(&diagram)
}

fn exported_dbml(editor: &mut Editor) -> String {
    let payload = json!({ "format": "dbml", "scope": "all", "options": {} });
    let bytes = Bytes::from_json(&editor.call("export", payload)["bytes"]).expect("bytes");
    String::from_utf8(bytes.0).expect("a text")
}

// AC: CM-14.2
#[test]
fn every_example_of_the_comment_is_right() {
    assert!(SYNTAX_COMMENT.lines().count() <= 30);
    for dialect in EVERY_DIALECT {
        let found = read(examples(), dialect);
        assert!(found.diagnostics.is_empty(), "{:?}", found.diagnostics);
        let schema = found.schema;
        let names: Vec<&str> = schema.tables.iter().map(|one| one.name.as_str()).collect();
        assert_eq!(names, ["teachers", "lessons"]);
        let (teachers, lessons) = (&schema.tables[0], &schema.tables[1]);
        assert_eq!(teachers.comment, "Everyone who gives lessons");
        let [id, email, subject, joined_at] = &teachers.columns[..] else {
            panic!("{:?}", teachers.columns);
        };
        assert!(id.primary_key && id.auto_increment);
        assert!(email.unique && !email.nullable);
        assert!(subject.default.is_some() && joined_at.default.is_some());
        assert_eq!(joined_at.comment, "First day");
        assert_eq!(schema.enums[0].name, "school_subject");
        assert_eq!(schema.enums[0].values.len(), 2);
        assert_eq!(lessons.indexes.len(), 1);
        assert_eq!(lessons.indexes[0].kind, IndexKind::Unique);
        assert_eq!(schema.groups[0].name, "school");
        let in_group = |table: &&Table| table.group_id.is_some();
        assert_eq!(schema.tables.iter().filter(in_group).count(), 2);
        // One relationship in each form.
        let linked: Vec<&str> = schema
            .relationships
            .iter()
            .map(|one| {
                let column_id = &one.from.column_ids[0];
                let mut columns = lessons.columns.iter();
                let column = columns.find(|column| column.id == *column_id);
                column.expect("a column of lessons").name.as_str()
            })
            .collect();
        assert_eq!(linked, ["teacher_id", "substitute_id"]);
    }
}

// AC: CM-14.4
#[test]
fn showing_the_comment_changes_nothing() {
    let empty = write_document(&Editor::new(false).diagram());
    for is_outside in [false, true] {
        for file_text in [&empty, &file_without_text()] {
            let mut editor = Editor::open(is_outside, file_text);
            let written = exported_dbml(&mut editor);
            let before = editor.diagram();
            let messages = editor.get();
            assert!(editor.text.starts_with(SYNTAX_COMMENT), "{}", editor.text);
            assert_eq!(result_of(answer_in(&messages))["diagnostics"], json!([]));
            assert_eq!(editor.diagram(), before);
            assert_eq!(editor.undo_label(), None);
            assert!(!editor.is_unsaved());
            // It is laid out already, but for the blank line at the end of an empty diagram's.
            let payload = json!({ "editor_revision": editor.text_revision });
            let changes = editor.call("dbml.format", payload)["changes"].clone();
            let is_blank = |change: &Value| change["insert"] == "\n";
            let changes = changes.as_array().expect("changes");
            assert!(changes.iter().all(is_blank), "{changes:?}");
            assert_eq!(changes.is_empty(), !before.schema.tables.is_empty());
            // Exports and links are of the writer's text.
            assert!(!written.contains("//"));
            assert_eq!(exported_dbml(&mut editor), written);
        }
    }
}

#[test]
fn a_change_on_the_canvas_before_the_first_edit_keeps_the_comment_on_top() {
    for is_outside in [false, true] {
        let mut editor = Editor::open(is_outside, &file_without_text());
        editor.get();
        let operations = rename_table(&mut editor, "customers", "clients");
        let payload = json!({ "label": "Change", "merge_key": null, "ops": operations });
        let messages = editor.send("apply", payload);
        // Only the changed words are sent, at their places behind the comment.
        let edits = events_of(&messages, "dbml.edits");
        let changes = edits[0]["changes"].as_array().expect("changes");
        let comment_length = SYNTAX_COMMENT.encode_utf16().count() as u64;
        let is_behind = |change: &Value| change["from"].as_u64() > Some(comment_length);
        assert!(changes.iter().all(is_behind), "{changes:?}");
        editor.take_edits(&messages);
        assert!(editor.text.starts_with(SYNTAX_COMMENT));
        assert!(editor.text.contains("\n\nTable clients {"));
        // The places of errors count it too.
        let answer = editor.replace("", "Table broken {\n");
        let place = editor.text.find("Table broken").expect("the table");
        assert_eq!(answer["errors"][0]["from"], json!(place));
    }
}

// AC: CM-14.3
#[test]
fn the_comment_is_the_persons_own_after_the_first_edit() {
    for is_outside in [false, true] {
        // Kept while they leave it, and changed as they like.
        let mut editor = Editor::open(is_outside, &file_without_text());
        editor.get();
        editor.replace("Everyone who gives lessons", "Mine");
        let kept = editor.text.clone();
        assert_eq!(editor.diagram().dbml_text.as_ref(), Some(&kept));
        let saved = editor.save();
        editor.open_file(&saved);
        editor.get();
        assert_eq!(editor.text, kept);

        // Deleted, it does not come back: not after a change, an undo, or a save and a reload.
        editor.replace(&kept[..kept.find("\n\n").expect("the end") + 2], "");
        assert!(editor.text.starts_with("Table"), "{}", editor.text);
        let operations = rename_table(&mut editor, "customers", "clients");
        editor.change(operations);
        editor.step("undo");
        let saved = editor.save();
        editor.open_file(&saved);
        editor.get();
        assert!(!editor.text.contains("//"), "{}", editor.text);

        // An emptied code stays empty.
        let mut editor = Editor::new(is_outside);
        editor.get();
        let shown = editor.text.clone();
        editor.replace(&shown, "");
        let saved = editor.save();
        editor.open_file(&saved);
        editor.get();
        assert_eq!(editor.text, "");
    }
}

// AC: CM-14.3
#[test]
fn a_text_of_the_persons_own_never_gets_the_comment() {
    let text = "Table a {\n  id int\n}\n";
    for is_outside in [false, true] {
        let mut typed = Editor::with_text(is_outside, text);
        typed.get();
        assert_eq!(typed.text, text);
        let saved = typed.save();
        let mut opened = Editor::open(is_outside, &saved);
        opened.get();
        assert_eq!(opened.text, text);

        // Imported while the editor shows the comment, the text takes its place.
        let mut editor = Editor::new(is_outside);
        editor.get();
        let shown = editor.text.clone();
        let bytes = json!({ "$bytes": text.as_bytes() });
        let parsed = editor.call("import.parse", json!({ "bytes": bytes, "format": "dbml" }));
        let payload = json!({ "import_id": parsed["import_id"], "on_conflict": "keep_both" });
        let messages = editor.send("import.apply", payload);
        editor.take_edits(&messages);
        assert_eq!(editor.text, text);
        // One undo gives back what was there.
        editor.step("undo");
        assert_eq!(editor.text, shown);
        editor.step("redo");
        assert_eq!(editor.text, text);
    }
}
