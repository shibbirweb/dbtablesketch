//! `dbml.locate` (CM-07) through the core's requests.

use serde_json::{Value, json};

use super::tests::{Editor, answer_in, result_of};

/// Names with quotes, letters of two UTF-16 units before them, a schema, an alias and a `Ref` of
/// several lines.
const TEXT: &str = "\
// 🛒🛒 The shop
Table \"cust 🛒\" as C {
  id int [pk]
}

Enum mood { good }

Table sales.orders [note: 'Open'] {
  id int [pk]
  customer_id int [ref: > C.id]
  parent_id int
  gift_id int
} // the end

Ref more {
  sales.orders.parent_id > sales.orders.id
  C.id < orders.gift_id
}

TableGroup all { C }
";

fn place_of(text: &str, found: &str) -> usize {
    let at = text.find(found).expect("the text has it");
    text[..at].encode_utf16().count()
}

fn part(text: &str, block: &Value, from: &str, to: &str) -> String {
    let units: Vec<u16> = text.encode_utf16().collect();
    let place = |name: &str| block[name].as_u64().expect("a place") as usize;
    String::from_utf16(&units[place(from)..place(to)]).expect("whole characters")
}

fn locate_at(editor: &mut Editor, found: &str) -> Value {
    let at = place_of(&editor.text, found);
    let editor_revision = editor.text_revision;
    let payload = json!({ "position": { "at": at, "editor_revision": editor_revision } });
    let answer = editor.call("dbml.locate", payload);
    assert_eq!(answer["text_revision"], json!(editor_revision));
    answer["block"].clone()
}

// AC: CM-07.1
#[test]
fn a_table_is_found_in_the_code_by_its_id() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, TEXT);
        let sent_schemas = editor.sent_schemas;
        let tables = editor.diagram().schema.tables;
        let expected = [
            ("\"cust 🛒\" as C", "Table \"cust"),
            ("sales.orders [", "Table sales"),
        ];
        for (table, (name, start)) in tables.iter().zip(expected) {
            let answer = editor.call("dbml.locate", json!({ "table": table.id }));
            let block = &answer["block"];
            assert_eq!(block["object"], json!({ "kind": "table", "id": table.id }));
            assert!(part(&editor.text, block, "name_from", "to").starts_with(name));
            let whole = part(&editor.text, block, "from", "to");
            assert!(whole.starts_with(start) && whole.ends_with('}'), "{whole}");
        }
        // Finding reads nothing anew, and the reader keeps its last reading.
        assert_eq!(
            editor.replace("parent_id int", "parent_id bigint")["errors"],
            json!([])
        );
        assert_eq!(editor.sent_schemas, sent_schemas);
    }
}

// AC: CM-07.2
#[test]
fn a_place_in_the_code_gives_the_table_or_the_relationship_there() {
    let mut editor = Editor::with_text(false, TEXT);
    let schema = editor.diagram().schema;
    let table = |place: usize| json!({ "kind": "table", "id": schema.tables[place].id });
    let line = |column_name: &str| {
        let columns = &schema.tables[1].columns;
        let column = columns.iter().find(|column| column.name == column_name);
        let column_id = &column.expect("a column").id;
        let mut relationships = schema.relationships.iter();
        let found = relationships.find(|one| one.from.column_ids.contains(column_id));
        json!({ "kind": "relationship", "id": found.expect("a relationship").id })
    };
    for (found, object) in [
        ("Table \"cust", table(0)),
        ("}\n\nEnum", table(0)),
        ("\n\nEnum", table(0)),
        ("customer_id int", table(1)),
        // A `ref` of a column stands in the table's block.
        ("> C.id]", table(1)),
        ("Ref more", line("parent_id")),
        ("parent_id >", line("parent_id")),
        ("C.id <", line("gift_id")),
        ("gift_id\n}", line("gift_id")),
        ("good }", Value::Null),
        ("all {", Value::Null),
    ] {
        assert_eq!(locate_at(&mut editor, found)["object"], object, "{found:?}");
    }
    assert_eq!(locate_at(&mut editor, "The shop"), Value::Null);
    let block = locate_at(&mut editor, "C.id <");
    assert!(part(&editor.text, &block, "from", "to").starts_with("C.id < orders.gift_id"));
}

// AC: CM-07.2
#[test]
fn a_code_with_a_mistake_still_leads_to_what_the_diagram_has() {
    let mut editor = Editor::with_text(false, TEXT);
    let tables = editor.diagram().schema.tables;
    editor.replace(
        "good }",
        "good }\nTabel broken {}\nTable new { id nothing.at.all }",
    );
    let block = locate_at(&mut editor, "customer_id int");
    assert_eq!(block["object"]["id"], json!(tables[1].id));
    // The diagram has nothing of this one yet.
    let block = locate_at(&mut editor, "new {");
    assert_eq!(block["object"], Value::Null);
}

// AC: CM-07.1
#[test]
fn a_search_waits_for_a_change_on_the_canvas_to_be_in_the_code() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, TEXT);
        let table_id = editor.diagram().schema.tables[1].id.clone();
        editor.start_change(
            json!([{ "op": "table.update", "id": table_id, "set": { "name": "invoices" } }]),
        );
        let messages = editor.send("dbml.locate", json!({ "table": table_id }));
        editor.take_edits(&messages);
        let answer = result_of(answer_in(&messages));
        assert_eq!(answer["text_revision"], json!(editor.text_revision));
        let named = part(&editor.text, &answer["block"], "name_from", "to");
        assert!(named.starts_with("sales.invoices"), "{named}");
    }
}

#[test]
fn a_search_for_what_is_not_there_says_so() {
    let mut editor = Editor::with_text(false, TEXT);
    let mut refused = |payload: Value| {
        let messages = editor.send("dbml.locate", payload);
        answer_in(&messages)["error"]["code"].clone()
    };
    assert_eq!(refused(json!({ "table": "nobody" })), "not_found");
    assert_eq!(refused(json!({})), "invalid_request");
    let other_text = json!({ "position": { "at": 0, "editor_revision": 1 } });
    assert_eq!(refused(other_text), "conflict");
    let past_the_end = json!({
        "position": { "at": 100_000, "editor_revision": editor.text_revision }
    });
    assert_eq!(
        editor.call("dbml.locate", past_the_end)["block"],
        Value::Null
    );
}
