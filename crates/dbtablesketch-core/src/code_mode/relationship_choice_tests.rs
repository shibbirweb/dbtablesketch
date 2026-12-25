//! Choosing the other place for relationships moves those the code has (CM-13.4).

use serde_json::{Value, json};

use super::syntax_comment::SYNTAX_COMMENT;
use super::tests::{Editor, answer_in, events_of, rename_table, result_of};
use crate::file_format::write_document;
use crate::model::{CodeRelationships, Diagram};

/// Every form of a relationship, with comments beside those that move and those that stay.
const LIBRARY: &str = "\
// The library
Table authors {
  id   int [pk] // the key
  mentor_id int
}


Table books {
\tid int [pk]
\tauthor_id int [not null, note: 'Who'] // written by
\teditor_id int
\tseller_id int // sold by
\tfirst_id int [
\t\tref: - books.id, // the first print
\t\tnote: 'First'
\t]
}

// The links

Ref: books.author_id > authors.id

// Checked in May
Ref: books.editor_id > authors.id
Ref: authors.mentor_id ?>? authors.id
Ref: books.seller_id > authors.id [delete: cascade]
Ref more {
  books.id <> authors.id
  authors.id < books.id
}
Ref {
  authors.mentor_id - books.id
  // an odd one
  books.editor_id > books.id
}

TableGroup shelf { books } // the end
";

/// `LIBRARY` with everything in its column that can go there.
fn library_in_columns() -> String {
    let mut text = LIBRARY.to_owned();
    for (old, new) in [
        (
            "  mentor_id int\n",
            "  mentor_id int [ref: ?>? authors.id, ref: - books.id]\n",
        ),
        ("note: 'Who']", "note: 'Who', ref: > authors.id]"),
        ("Ref: books.author_id > authors.id\n", ""),
        ("Ref: authors.mentor_id ?>? authors.id\n", ""),
        ("  authors.mentor_id - books.id\n", ""),
    ] {
        assert_eq!(text.matches(old).count(), 1, "{old}");
        text = text.replace(old, new);
    }
    text
}

fn choice(code_relationships: &str) -> Value {
    json!([{ "op": "settings.update", "set": { "code_relationships": code_relationships } }])
}

/// The diagram without the setting, its text and its dates.
fn without_choice(editor: &mut Editor) -> Diagram {
    let mut diagram = editor.drawn();
    diagram.settings.code_relationships = CodeRelationships::Separate;
    diagram
}

// AC: CM-13.4
#[test]
fn the_other_choice_moves_what_fits_and_leaves_every_other_line() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, LIBRARY);
        let before = without_choice(&mut editor);
        let messages = editor.change(choice("in_column"));
        assert_eq!(editor.text, library_in_columns());
        assert_eq!(events_of(&messages, "dbml.edits").len(), 1);
        assert!(events_of(&messages, "dbml.rewritten").is_empty());
        assert_eq!(without_choice(&mut editor), before, "ids, lines and all");
        editor.assert_text_is_the_diagram("in the column");

        // One undo gives back the setting and the text, and redo makes both again.
        editor.step("undo");
        assert_eq!(editor.text, LIBRARY);
        assert_eq!(editor.drawn(), before);
        editor.step("redo");
        assert_eq!(editor.text, library_in_columns());
        let settings = editor.diagram().settings;
        assert_eq!(settings.code_relationships, CodeRelationships::InColumn);

        // Back again, each is a `Ref` of its own behind the last one; the commented one stays.
        editor.change(choice("separate"));
        assert!(!editor.text.contains("[ref") && !editor.text.contains(", ref"));
        assert!(editor.text.contains("ref: - books.id, // the first print"));
        assert!(editor.text.contains(
            "  books.editor_id > books.id\n}\nRef: authors.mentor_id ?>? authors.id\nRef: authors.mentor_id - books.id\nRef: books.author_id > authors.id\n\nTableGroup"
        ), "{}", editor.text);
        assert!(editor.text.contains("  mentor_id int\n}"));
        assert_eq!(without_choice(&mut editor), before);
        editor.assert_text_is_the_diagram("separate again");
        // The typed text is read as before.
        let answer = editor.replace("\teditor_id int\n", "\teditor_id bigint\n");
        assert_eq!(answer["errors"], json!([]));
    }
}

// AC: CM-13.4
#[test]
fn the_choice_is_one_step_with_the_rest_of_apply() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, LIBRARY);
        let before = editor.drawn();
        let mut operations = rename_table(&mut editor, "authors", "writers");
        let settings = json!({ "code_relationships": "in_column", "comments_collapsed": true });
        let list = operations.as_array_mut().expect("operations");
        list.push(json!({ "op": "settings.update", "set": settings }));
        editor.change(operations);
        assert_eq!(
            editor.text,
            library_in_columns()
                .replace("Table authors", "Table writers")
                .replace("authors.", "writers.")
        );
        editor.step("undo");
        assert_eq!(editor.text, LIBRARY);
        assert_eq!(editor.drawn(), before);
        assert_eq!(editor.undo_label().as_deref(), Some("Edit code"));
    }
}

// AC: CM-13.4
#[test]
fn an_empty_ref_goes_and_one_with_a_comment_of_its_own_stays() {
    let tables = "Table a {\n  id int\n  b_id int\n}\nTable b {\n  id int\n}\n";
    let in_column = tables.replace("  b_id int\n", "  b_id int [ref: > b.id]\n");
    for (relationships, expected) in [
        ("Ref {\n  a.b_id > b.id\n}\n", in_column.clone()),
        ("Ref {\n  b.id < a.b_id\n}\n", in_column.clone()),
        ("Ref: a.b_id > b.id // why\n", String::new()),
        ("Ref: a.b_id /* why */ > b.id\n", String::new()),
        ("// why\nRef {\n  a.b_id > b.id\n}\n", String::new()),
        ("Ref { // why\n  a.b_id > b.id\n}\n", String::new()),
        ("Ref {\n  a.b_id > b.id\n  // why\n}\n", String::new()),
        ("Ref named {\n  a.b_id > b.id\n}\n", String::new()),
        (
            "Ref [color: #fff000] {\n  a.b_id > b.id\n}\n",
            String::new(),
        ),
        // Written twice, both stay.
        ("Ref: a.b_id > b.id\nRef: b.id < a.b_id\n", String::new()),
    ] {
        let text = format!("{tables}{relationships}");
        let mut editor = Editor::with_text(false, &text);
        editor.change(choice("in_column"));
        let expected = if expected.is_empty() { text } else { expected };
        assert_eq!(editor.text, expected, "{relationships}");
    }
}

// AC: CM-13.4
#[test]
fn a_setting_with_a_comment_of_its_own_stays_in_its_column() {
    let text = |settings: &str| {
        format!("Table a {{\n  id int\n  b_id int {settings}\n}}\nTable b {{\n  id int\n}}\n")
    };
    for settings in [
        "[ref: > b.id /* why */]",
        "[ref: /* why */ > b.id, unique]",
        "[\n    unique,\n    ref: > b.id // why\n  ]",
        "[\n    ref: > b.id, // why\n    unique\n  ]",
        "[\n    // why\n    ref: > b.id,\n    unique\n  ]",
    ] {
        let mut editor = Editor::with_text(false, &text(settings));
        editor.change(choice("in_column"));
        editor.change(choice("separate"));
        assert_eq!(editor.text, text(settings));
    }
    for (settings, left) in [
        ("[ref: > b.id] // of the column", "// of the column"),
        ("[unique, ref: > b.id]", "[unique]"),
        ("[ref: > b.id, /* one */ unique]", "[ /* one */ unique]"),
        (
            "[\n    // one\n    unique,\n    ref: > b.id\n  ]",
            "[\n    // one\n    unique\n  ]",
        ),
    ] {
        let mut editor = Editor::with_text(false, &text(settings));
        editor.change(choice("in_column"));
        editor.change(choice("separate"));
        let expected = format!("{}\nRef: a.b_id > b.id\n", text(left));
        assert_eq!(editor.text, expected, "{settings}");
    }
}

// AC: CM-13.4
#[test]
fn a_code_never_edited_is_written_in_the_other_form() {
    for is_outside in [false, true] {
        let mut diagram = Editor::with_text(false, LIBRARY).diagram();
        diagram.dbml_text = None;
        let mut editor = Editor::open(is_outside, &write_document(&diagram));
        editor.get();
        let shown = editor.text.clone();
        let payload = json!({ "label": "Change", "merge_key": null, "ops": choice("in_column") });
        let messages = editor.send("apply", payload);
        result_of(answer_in(&messages));
        editor.take_edits(&messages);
        assert!(editor.text.starts_with(SYNTAX_COMMENT));
        assert!(editor.text.contains("ref: > authors.id]\n"));
        assert_eq!(editor.diagram().dbml_text, None);
        let messages = editor.send("undo", json!({}));
        editor.take_edits(&messages);
        assert_eq!(editor.text, shown);
    }
}

// AC: CM-13.4
#[test]
fn changes_that_wait_follow_the_choice_of_their_time() {
    let text = "Table a {\n  id int\n  b_id int\n}\nTable b {\n  id int\n}\n";
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, text);
        editor.call("dbml.close", json!({}));
        let schema = editor.diagram().schema;
        let end = |table: usize, column: usize| {
            let table = &schema.tables[table];
            json!({ "table_id": table.id, "column_ids": [table.columns[column].id] })
        };
        let relationship = json!({
            "id": "added", "kind": "many_to_one", "from": end(0, 1), "to": end(1, 0),
        });
        let added = json!([{ "op": "relationship.add", "relationship": relationship }]);
        for operations in [added, choice("in_column")] {
            let payload = json!({ "label": "Change", "merge_key": null, "ops": operations });
            editor.call("apply", payload);
        }
        editor.get();
        // The first change wrote a `Ref` with a blank line above it, which stays.
        let in_column = text.replace("  b_id int\n", "  b_id int [ref: > b.id]\n");
        assert_eq!(editor.text, format!("{in_column}\n"));
        editor.step("undo");
        assert_eq!(editor.text, format!("{text}\nRef: a.b_id > b.id\n"));
        editor.step("undo");
        assert_eq!(editor.text, text);
    }
}

// AC: CM-13.4
#[test]
fn with_errors_in_the_code_only_this_setting_is_refused() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, LIBRARY);
        editor.replace("Table books {", "Table books");
        let before = editor.drawn();
        let payload = |operations: Value| json!({ "label": "Settings", "merge_key": null, "ops": operations });
        let refused = editor.send("apply", payload(choice("in_column")));
        let error = &answer_in(&refused)["error"];
        assert_eq!(error["code"], "invalid_op");
        assert_eq!(
            error["message"],
            "Fix the errors in the code to change where relationships are written."
        );
        assert_eq!(editor.drawn(), before);
        // Saying the choice there is goes with the others.
        let settings = json!({ "code_relationships": "separate", "comments_collapsed": true });
        let others = json!([{ "op": "settings.update", "set": settings }]);
        editor.call("apply", payload(others));
        assert!(editor.diagram().settings.comments_collapsed);
        // Mended, it can be chosen.
        editor.replace("Table books", "Table books {");
        editor.change(choice("in_column"));
        assert_eq!(editor.text, library_in_columns());
    }
}
