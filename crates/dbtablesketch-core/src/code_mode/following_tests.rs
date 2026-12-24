//! When the text follows the diagram (D3 of the code-mode plan): at once while an editor shows it,
//! else before a save; and what happens to a text the document takes in from another one.

use serde_json::{Value, json};

use super::syntax_comment::SYNTAX_COMMENT;
use super::tests::{
    Editor, SHOP, answer_in, delete_table, events_of, opened_shop, rename_table, result_of,
    shown_code, table_id,
};
use crate::dbml::{Operations, ReadText, differing_ids, whole_text, write_dbml};
use crate::file_format::{read_document, write_document};
use crate::model::{CodeRelationships, Diagram};
use crate::protocol::{Bytes, CoreFailure, ErrorCode};

/// Runs operations on the canvas as one step, without looking at the text.
fn apply(editor: &mut Editor, operations: Value) -> Vec<Value> {
    let payload = json!({ "label": "Change", "merge_key": null, "ops": operations });
    let messages = editor.send("apply", payload);
    result_of(answer_in(&messages));
    messages
}

fn saved_diagram(file_text: &str) -> Diagram {
    let read = read_document(file_text.as_bytes());
    read.expect("a diagram").diagram
}

/// The shop without a kept text, as a file.
fn file_without_text() -> String {
    let mut diagram = Editor::with_text(false, SHOP).diagram();
    diagram.dbml_text = None;
    write_document(&diagram)
}

// AC: CM-04.1, CM-04.3
#[test]
fn the_writers_text_follows_while_it_is_shown_and_none_is_kept() {
    for is_outside in [false, true] {
        let mut editor = Editor::open(is_outside, &file_without_text());
        editor.get();
        let sent_schemas = editor.sent_schemas;
        let operations = rename_table(&mut editor, "customers", "clients");
        let messages = apply(&mut editor, operations);
        // The answer comes first, and the edits are where the text differs.
        let place = |name: &str| messages.iter().position(|message| message["event"] == name);
        let answered_at = messages.iter().position(|message| message["ok"] == true);
        assert!(answered_at < place("dbml.edits"), "{messages:?}");
        assert!(place("dbml.edits") < place("dbml.diagnostics"));
        let edits = events_of(&messages, "dbml.edits");
        assert_eq!(edits[0]["changes"].as_array().map(Vec::len), Some(2));
        editor.take_edits(&messages);
        let shown = shown_code(&editor.diagram());
        assert_eq!(editor.text, shown);

        let messages = editor.send("undo", json!({}));
        editor.take_edits(&messages);
        let shown = shown_code(&editor.diagram());
        assert_eq!(editor.text, shown);
        assert_eq!(editor.diagram().dbml_text, None);
        assert_eq!(
            editor.sent_schemas, sent_schemas,
            "the reader keeps up with the changes"
        );

        // Typed after a change, the ids are still the diagram's.
        let id = table_id(&editor.diagram(), "orders");
        let answer = editor.replace("Table orders {", "// Paid\nTable orders {\n  total int");
        assert_eq!(answer["errors"], json!([]));
        assert_eq!(table_id(&editor.diagram(), "orders"), id);
        assert_eq!(editor.diagram().schema.tables[1].columns.len(), 3);
        editor.assert_text_is_the_diagram("typed after a change");
    }
}

#[test]
fn an_edit_of_the_text_before_a_change_is_refused_with_the_change_told_first() {
    let mut editor = Editor::open(true, &file_without_text());
    editor.get();
    let payload = editor.edit_payload("  name text", "  full_name text");
    let operations = rename_table(&mut editor, "customers", "clients");
    let change = json!({ "label": "Change", "merge_key": null, "ops": operations });
    editor.start("apply", change);
    let messages = editor.start("dbml.edit", payload);
    assert_eq!(messages[0]["event"], "dbml.edits");
    assert_eq!(answer_in(&messages)["error"]["code"], "conflict");
}

// The core's side of CM-04.6.
#[test]
fn a_refused_edit_moved_behind_the_edits_it_did_not_know_loses_nothing() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, SHOP);
        let revision = editor.text_revision;
        let operations = rename_table(&mut editor, "customers", "clients");
        let messages = editor.change(operations);
        assert_eq!(events_of(&messages, "dbml.edits").len(), 1);
        // Typed before the editor saw that event.
        let typed = json!({
            "changes": [{ "from": SHOP.find("  name").expect("it"), "to": SHOP.find("  name").expect("it"), "insert": "  email text\n" }],
            "editor_revision": revision,
        });
        let messages = editor.send("dbml.edit", typed);
        let refused = &answer_in(&messages)["error"];
        assert_eq!(refused["code"], "conflict");
        assert_eq!(
            refused["details"]["text_revision"],
            json!(editor.text_revision)
        );
        // Why an editor sends one edit at a time: the revision the next one would guess is that
        // of the text with the change in it, which it has not seen.
        assert_eq!(editor.text_revision, revision + 1);
        let answer = editor.replace("  name text", "  email text\n  name text");
        assert_eq!(answer["errors"], json!([]));
        let tables = editor.diagram().schema.tables;
        assert_eq!(
            (tables[0].name.as_str(), tables[0].columns.len()),
            ("clients", 3)
        );
    }
}

#[test]
fn a_closed_editor_hears_nothing_and_the_text_waits() {
    let mut editor = Editor::with_text(true, SHOP);
    editor.call("dbml.close", json!({}));
    for (old, new) in [("customers", "clients"), ("orders", "sales")] {
        let operations = rename_table(&mut editor, old, new);
        let messages = apply(&mut editor, operations);
        assert!(events_of(&messages, "dbml.edits").is_empty());
    }
    assert_eq!(editor.diagram().dbml_text.as_deref(), Some(SHOP));
    let messages = editor.get();
    assert!(events_of(&messages, "dbml.rewritten").is_empty());
    let expected = SHOP
        .replace("customers", "clients")
        .replace("orders", "sales");
    assert_eq!(editor.text, expected);
    // Each change still has its own step.
    editor.step("undo");
    assert_eq!(editor.text, SHOP.replace("customers", "clients"));
}

// AC: CM-03.7
#[test]
fn a_save_brings_the_text_up_to_date_first() {
    for is_outside in [false, true] {
        for request in ["serialize", "export"] {
            let mut editor = opened_shop(is_outside);
            // More than one reading makes edits of.
            for number in 0..23 {
                let old = if number == 0 {
                    "customers".to_owned()
                } else {
                    format!("table_{number}")
                };
                let new = format!("table_{}", number + 1);
                let operations = rename_table(&mut editor, &old, &new);
                apply(&mut editor, operations);
            }
            assert_eq!(editor.diagram().dbml_text.as_deref(), Some(SHOP));
            let expected = SHOP.replace("customers", "table_23");
            let file_text = if request == "serialize" {
                editor.save()
            } else {
                let export = json!({ "format": "json", "scope": "all", "options": {} });
                editor.call("export", export);
                editor.save()
            };
            assert_eq!(
                saved_diagram(&file_text).dbml_text.as_ref(),
                Some(&expected)
            );
            assert!(!editor.is_unsaved());
            // Opened again, the comments are there and nothing is written anew.
            editor.open_file(&file_text);
            let messages = editor.get();
            assert!(events_of(&messages, "dbml.rewritten").is_empty());
            assert_eq!(editor.text, expected);
        }
    }
}

#[test]
fn a_save_waits_for_what_was_typed_too() {
    let mut editor = Editor::with_text(true, SHOP);
    let payload = editor.edit_payload("  name text", "  name text\n  email text");
    editor.start("dbml.edit", payload);
    let messages = editor.start("serialize", json!({ "format": "dbtablesketch" }));
    assert!(messages.is_empty() && editor.core.is_waiting_for_code());
    let messages = editor.finish();
    let answers: Vec<_> = messages.iter().filter(|one| one["ok"] == true).collect();
    assert_eq!(answers.len(), 2);
    assert!(!editor.core.is_waiting_for_code() && !editor.is_unsaved());
    let saved = editor.save();
    assert_eq!(saved_diagram(&saved).schema.tables[0].columns.len(), 3);
}

// D4 of the code-mode plan.
#[test]
fn a_save_never_waits_for_a_reader_that_does_not_come() {
    let serialize = json!({ "format": "dbtablesketch" });
    let mut editor = opened_shop(true);
    let operations = rename_table(&mut editor, "customers", "clients");
    apply(&mut editor, operations);
    // It fails: the save goes on at once.
    assert!(editor.start("serialize", serialize.clone()).is_empty());
    let reading = editor.take_reading().expect("the change");
    let reading_id = reading.request.reading_id;
    let failure = CoreFailure::new(ErrorCode::Internal, "not loaded");
    editor
        .core
        .deliver_code_reading_failure(reading_id, failure);
    let mut messages = Vec::new();
    while editor.core.has_pending_work() {
        messages.extend(editor.core.run_pending_work(&mut editor.environment));
    }
    assert_eq!(answer_in(&messages)["ok"], true);
    assert_eq!(editor.diagram().dbml_text.as_deref(), Some(SHOP));

    // It says nothing: the host ends the wait.
    let operations = rename_table(&mut editor, "orders", "sales");
    apply(&mut editor, operations);
    editor.start("serialize", serialize.clone());
    let reading = editor.take_reading().expect("both changes");
    let messages = editor.core.stop_waiting_for_code(&mut editor.environment);
    assert_eq!(answer_in(&messages)["ok"], true);
    assert!(!editor.is_unsaved());
    // It comes after all: the text follows and has to be saved again.
    editor.answer_reading(&reading);
    editor.finish();
    let expected = SHOP
        .replace("customers", "clients")
        .replace("orders", "sales");
    assert_eq!(editor.diagram().dbml_text.as_ref(), Some(&expected));
    assert!(editor.is_unsaved());

    // Another diagram ends the wait too, and the save has the one it was asked for.
    let operations = rename_table(&mut editor, "clients", "buyers");
    apply(&mut editor, operations);
    editor.start("serialize", serialize);
    let messages = editor.send("new", json!({ "name": "Other", "dialect": "mysql" }));
    let answers: Vec<_> = messages.iter().filter(|one| one["ok"] == true).collect();
    assert_eq!(answers.len(), 2);
    let bytes = &answers[0]["result"]["bytes"]["$bytes"];
    assert!(bytes.as_str().expect("a file").contains("buyers"));
}

#[test]
fn the_project_follows_a_new_name_and_undo_takes_it_back() {
    for is_outside in [false, true] {
        let text = format!("Project shop {{ // ours\n  Note: 'Sells'\n}}\n{SHOP}");
        let mut editor = Editor::with_text(is_outside, &text);
        assert_eq!(editor.diagram().name, "shop");
        let update =
            json!([{ "op": "diagram.update", "set": { "name": "store", "description": "Buys" } }]);
        editor.change(update);
        let changed = text
            .replace("Project shop", "Project store")
            .replace("'Sells'", "'Buys'");
        assert_eq!(editor.text, changed);
        editor.step("undo");
        assert_eq!(editor.text, text);
        // What the reader knows went back too: a comment does not rename the diagram.
        editor.replace("// ours", "// ours, still");
        assert_eq!(editor.diagram().name, "shop");
        editor.step("redo");
        assert_eq!(editor.diagram().name, "store");
        assert_eq!(editor.text, changed.replace("// ours", "// ours, still"));
        editor.replace("  Note: 'Buys'\n", "");
        assert_eq!(editor.diagram().description, "");
    }
}

// AC: CM-04.1, CM-04.2
#[test]
fn a_restored_version_brings_its_own_text_and_undo_the_one_before() {
    for is_outside in [false, true] {
        for is_shown in [false, true] {
            let mut editor = Editor::with_text(is_outside, SHOP);
            let version = editor.save();
            let operations = delete_table(&mut editor, "customers");
            editor.change(operations);
            editor.replace("Table orders {", "// Since then\nTable orders {");
            let (text, before) = (editor.text.clone(), editor.drawn());
            if !is_shown {
                editor.call("dbml.close", json!({}));
            }
            let replace = json!([{ "op": "document.replace", "json": version }]);
            let messages = apply(&mut editor, replace);
            assert_eq!(
                events_of(&messages, "dbml.edits").len(),
                usize::from(is_shown)
            );
            assert_eq!(editor.diagram().dbml_text.as_deref(), Some(SHOP));
            assert_eq!(editor.diagram().schema.tables.len(), 2);
            editor.get();
            assert_eq!(editor.text, SHOP);
            editor.step("undo");
            assert_eq!(editor.text, text);
            assert_eq!(editor.drawn(), before);
            editor.step("redo");
            assert_eq!(editor.text, SHOP);
            editor.assert_text_is_the_diagram("restored again");
        }
    }
}

#[test]
fn a_restored_version_without_a_text_leaves_the_comments() {
    let mut editor = Editor::with_text(true, SHOP);
    let operations = rename_table(&mut editor, "customers", "clients");
    editor.change(operations);
    let version = file_without_text();
    let replace = json!([{ "op": "document.replace", "json": version }]);
    editor.change(replace);
    editor.assert_text_is_the_diagram("restored");
    assert!(editor.text.contains("// The shop"), "{}", editor.text);

    // The other way round: the version's text comes to a diagram that had none.
    let version = Editor::with_text(true, SHOP).save();
    let mut editor = Editor::new(true);
    let replace = json!([{ "op": "document.replace", "json": version }]);
    apply(&mut editor, replace);
    editor.get();
    assert_eq!(editor.text, SHOP);
    editor.step("undo");
    assert_eq!(editor.diagram().schema.tables.len(), 0);
    editor.assert_text_is_the_diagram("undone");
}

#[test]
fn a_version_whose_text_was_behind_is_brought_in_line() {
    let mut editor = Editor::with_text(true, SHOP);
    let mut version = editor.diagram();
    version.schema.tables[0].name = "clients".to_owned();
    let replace = json!([{ "op": "document.replace", "json": write_document(&version) }]);
    editor.change(replace);
    let expected = SHOP
        .replace("Table customers", "Table clients")
        .replace("customers.id", "clients.id");
    assert_eq!(editor.text, expected);
}

/// Lets code mode write relationships in their columns.
fn write_in_columns(editor: &mut Editor) {
    let set = json!({ "code_relationships": "in_column" });
    apply(editor, json!([{ "op": "settings.update", "set": set }]));
}

/// Adds a relationship from `orders.id` to `customers.id`.
fn add_relationship(editor: &mut Editor) -> Vec<Value> {
    let tables = editor.diagram().schema.tables;
    let end = |name: &str| {
        let table = tables.iter().find(|table| table.name == name);
        let table = table.expect("the table");
        json!({ "table_id": table.id, "column_ids": [table.columns[0].id] })
    };
    let relationship = json!({ "id": "01a2291d-7571-7000-8000-000000000001",
        "kind": "one_to_one", "from": end("orders"), "to": end("customers") });
    editor.change(json!([{ "op": "relationship.add", "relationship": relationship }]))
}

// AC: CM-13.2, CM-13.5
#[test]
fn a_drawn_relationship_goes_where_the_setting_says_and_undo_takes_it_out() {
    for is_outside in [false, true] {
        // The `Ref` that is typed keeps its form, whatever was chosen before.
        let mut editor = Editor::new(is_outside);
        write_in_columns(&mut editor);
        editor.get();
        let shown = editor.text.clone();
        assert_eq!(editor.replace(&shown, SHOP)["errors"], json!([]));
        assert_eq!(editor.text, SHOP);
        add_relationship(&mut editor);
        let expected = SHOP.replace(
            "Table orders {\n  id int [pk]",
            "Table orders {\n  id int [pk, ref: - customers.id]",
        );
        assert_eq!(editor.text, expected);
        editor.step("undo");
        assert_eq!(editor.text, SHOP);
        // Typing the other form is taken as it is.
        let link = "Ref: orders.customer_id > customers.id\n";
        let typed = format!("{link}Ref: orders.id > customers.id\n");
        assert_eq!(editor.replace(link, &typed)["errors"], json!([]));
        assert_eq!(editor.text, SHOP.replace(link, &typed));
        assert_eq!(editor.diagram().schema.relationships.len(), 2);
        editor.assert_text_is_the_diagram("typed the other form");
    }
}

// AC: CM-13.2
#[test]
fn the_writers_text_and_file_have_relationships_in_columns() {
    for is_outside in [false, true] {
        let mut diagram = saved_diagram(&file_without_text());
        diagram.settings.code_relationships = CodeRelationships::InColumn;
        let mut editor = Editor::open(is_outside, &write_document(&diagram));
        editor.get();
        let line = "customer_id int [null, ref: > customers.id]";
        assert!(editor.text.contains(line), "{}", editor.text);
        let written = dbml_file(&mut editor, json!("all"));
        assert_eq!(editor.text, format!("{SYNTAX_COMMENT}\n{written}"));
        // A comment changes nothing in the diagram, so it is no undo step.
        let step = editor.undo_label();
        editor.replace("Table orders {", "// Paid\nTable orders {");
        assert_eq!(editor.undo_label(), step);
        assert!(editor.text.contains(line), "{}", editor.text);
    }
}

// AC: CM-04.4
#[test]
fn no_layout_command_changes_the_text() {
    let mut editor = Editor::with_text(true, SHOP);
    let diagram = editor.diagram();
    let (table, line) = (
        table_id(&diagram, "orders"),
        &diagram.schema.relationships[0].id,
    );
    let route = json!({ "from_side": "left", "to_side": "right", "vertical_xs": [1.0], "horizontal_ys": [] });
    let revision = editor.text_revision;
    for operation in [
        json!({ "op": "layout.move", "moves": [{ "id": table, "x": 900, "y": 40 }] }),
        json!({ "op": "layout.resize", "id": table, "width": 400 }),
        json!({ "op": "layout.collapse", "ids": [table], "collapsed": true }),
        json!({ "op": "layout.route", "id": line, "route": route }),
        json!({ "op": "layout.route", "id": line, "route": null }),
        json!({ "op": "layout.flow", "id": line, "reversed": true }),
        json!({ "op": "layout.lock", "ids": [table], "locked": true }),
        json!({ "op": "settings.update", "set": { "comments_collapsed": true } }),
    ] {
        let messages = apply(&mut editor, json!([operation]));
        assert!(events_of(&messages, "dbml.edits").is_empty(), "{operation}");
        let messages = editor.send("undo", json!({}));
        assert!(events_of(&messages, "dbml.edits").is_empty(), "{operation}");
    }
    let code = &editor.core.state_for_tests().code;
    assert_eq!(code.text_revision, revision);
    assert_eq!(editor.diagram().dbml_text.as_deref(), Some(SHOP));
}

/// Whether a text can say the diagram at all: two tables can have one name.
fn can_be_said(diagram: &Diagram) -> bool {
    let schema = &diagram.schema;
    let mut count = 0;
    let read = ReadText::new(write_dbml(schema), diagram.dialect, schema, &mut || {
        count += 1;
        format!("other-{count}")
    });
    !read.has_errors() && differing_ids(&read.schema, schema).is_empty()
}

fn check_operations_with_undo(is_outside: bool) {
    let mut run_count = 0;
    for seed in 0..30 {
        let mut editor = Editor::with_text(is_outside, &whole_text());
        let mut operations = Operations::new(seed);
        for number in 0..50 {
            let Some(operation) = operations.any(&editor.diagram(), number) else {
                continue;
            };
            let context = format!("seed {seed}: {operation}");
            let (text, before) = (editor.text.clone(), editor.drawn());
            let payload = json!({ "label": "Change", "merge_key": null, "ops": [operation] });
            let messages = editor.send("apply", payload);
            if answer_in(&messages)["ok"] != true {
                continue;
            }
            editor.take_edits(&messages);
            if !can_be_said(&editor.diagram()) {
                editor.step("undo");
                assert_eq!(editor.text, text, "{context}");
                continue;
            }
            run_count += 1;
            assert!(
                events_of(&messages, "dbml.rewritten").is_empty(),
                "{context}"
            );
            editor.assert_text_is_the_diagram(&context);
            let (text_after, after) = (editor.text.clone(), editor.drawn());
            editor.step("undo");
            assert_eq!(editor.text, text, "{context}");
            assert_eq!(editor.drawn(), before, "{context}");
            editor.step("redo");
            assert_eq!(editor.text, text_after, "{context}");
            assert_eq!(editor.drawn(), after, "{context}");
        }
    }
    assert!(run_count > 700, "only {run_count} operations ran");
}

// AC: CM-04.1
#[test]
fn undo_and_redo_after_every_operation_bring_the_text_back() {
    check_operations_with_undo(false);
}

// AC: CM-04.1
#[test]
fn undo_and_redo_after_every_operation_work_with_a_reader_outside() {
    check_operations_with_undo(true);
}

/// The DBML file of a scope.
fn dbml_file(editor: &mut Editor, scope: Value) -> String {
    let export = json!({ "format": "dbml", "scope": scope, "options": {} });
    let answer = editor.call("export", export);
    assert_eq!(answer["mime"], "text/plain");
    let bytes = Bytes::from_json(&answer["bytes"]).expect("bytes");
    String::from_utf8(bytes.0).expect("a text")
}

// AC: CM-10.1
#[test]
fn a_dbml_file_of_the_whole_diagram_is_its_code_brought_up_to_date() {
    for is_outside in [false, true] {
        let mut editor = opened_shop(is_outside);
        editor.call("dbml.close", json!({}));
        let operations = rename_table(&mut editor, "customers", "clients");
        apply(&mut editor, operations);
        let expected = SHOP.replace("customers", "clients");
        assert_eq!(dbml_file(&mut editor, json!("all")), expected);
        // The code is of the whole diagram, so a part of it is written.
        let id = table_id(&editor.diagram(), "clients");
        let part = dbml_file(&mut editor, json!({ "ids": [id] }));
        assert!(part.contains("Table clients") && !part.contains("// The shop"));
    }
}

// AC: CM-10.1
#[test]
fn a_diagram_never_edited_as_code_gets_the_writers_dbml_file() {
    for is_outside in [false, true] {
        let mut editor = Editor::open(is_outside, &file_without_text());
        let written = write_dbml(&editor.diagram().schema);
        assert_eq!(dbml_file(&mut editor, json!("all")), written);
        // The comment that shows the syntax is the editor's alone (CM-14.4).
        editor.get();
        let shown = shown_code(&editor.diagram());
        assert_eq!(editor.text, shown);
        assert_eq!(dbml_file(&mut editor, json!("all")), written);
    }
}

// AC: CM-10.2
#[test]
fn a_dbml_file_of_a_code_with_a_mistake_is_the_code_as_written() {
    for is_outside in [false, true] {
        let mut editor = opened_shop(is_outside);
        editor.get();
        let answer = editor.replace("  id int [pk]\n  name", "  id int [pk\n  name");
        assert_ne!(answer["errors"], json!([]));
        let expected = SHOP.replace("[pk]\n  name", "[pk\n  name");
        assert_eq!(dbml_file(&mut editor, json!("all")), expected);
    }
}
