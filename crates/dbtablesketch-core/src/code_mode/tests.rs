//! Code mode through the core's requests, once with the text read in process and once as a host
//! reads it outside (`core.wasm`), where every reading crosses as JSON text.

use std::collections::BTreeSet;

use serde_json::{Value, json};

use super::syntax_comment::SYNTAX_COMMENT;
use super::{CodeReader, OutsideCodeReading};
use crate::dbml::{ReadText, differing_ids, map_to_schema, parse, write_dbml};
use crate::file_format::read_document;
use crate::geometry::{IndexEntries, ViewOptions};
use crate::model::Diagram;
use crate::protocol::{CoreFailure, ErrorCode};
use crate::{Core, CoreEnvironment};

/// A diagram whose kept text, with comments, reads to its own schema.
const BLOG_WITH_TEXT: &str =
    include_str!("../../../../packages/file-format/fixtures/valid/dbml-text.dbts.json");

pub(super) const SHOP: &str = "\
// The shop
Table customers {
  id int [pk]
  name text // shown on the bill
}

Table orders {
  id int [pk]
  customer_id int
}

Ref: orders.customer_id > customers.id
";

/// A stopped clock and random bytes that count up, so all ids differ.
pub(super) struct CountingEnvironment {
    next_number: u128,
}

impl CoreEnvironment for CountingEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        1_797_067_805_007
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        self.next_number += 1;
        let number_bytes = self.next_number.to_be_bytes();
        for (byte, number_byte) in bytes.iter_mut().rev().zip(number_bytes.iter().rev()) {
            *byte = *number_byte;
        }
    }
}

/// An editor beside a core: it sends what is typed and keeps the text as it knows it.
pub(super) struct Editor {
    pub(super) core: Core,
    pub(super) environment: CountingEnvironment,
    /// The reader of the host, when the text is read outside the core.
    pub(super) outside_reader: Option<CodeReader>,
    /// How many readings carried the whole schema.
    pub(super) sent_schemas: usize,
    next_request_id: u64,
    pub(super) text: String,
    pub(super) text_revision: u64,
}

impl Editor {
    pub(super) fn new(is_outside: bool) -> Self {
        let mut editor = Self {
            core: Core::new("9.9.9"),
            environment: CountingEnvironment { next_number: 0 },
            outside_reader: is_outside.then(CodeReader::new),
            sent_schemas: 0,
            next_request_id: 1,
            text: String::new(),
            text_revision: 0,
        };
        editor.call("new", json!({ "name": "Shop", "dialect": "postgresql" }));
        editor
    }

    /// A new diagram made by typing `text`.
    pub(super) fn with_text(is_outside: bool, text: &str) -> Self {
        let mut editor = Self::new(is_outside);
        editor.get();
        let shown = editor.text.clone();
        assert_eq!(editor.replace(&shown, text)["errors"], json!([]));
        editor
    }

    pub(super) fn open(is_outside: bool, file_text: &str) -> Self {
        let mut editor = Self::new(is_outside);
        editor.open_file(file_text);
        editor
    }

    pub(super) fn open_file(&mut self, file_text: &str) {
        self.call(
            "open",
            json!({ "bytes": { "$bytes": file_text.as_bytes() } }),
        );
    }

    pub(super) fn message(&mut self, request_type: &str, payload: Value) -> Value {
        self.next_request_id += 1;
        json!({ "v": 1, "id": self.next_request_id, "type": request_type, "payload": payload })
    }

    pub(super) fn start(&mut self, request_type: &str, payload: Value) -> Vec<Value> {
        let message = self.message(request_type, payload);
        self.core.handle_message(&message, &mut self.environment)
    }

    /// The next reading, as the host takes it out.
    pub(super) fn take_reading(&mut self) -> Option<OutsideCodeReading> {
        let reading = self.core.state_for_tests().next_code_reading()?;
        self.sent_schemas += usize::from(reading.schema_json.is_some());
        Some(reading)
    }

    pub(super) fn read_outside(&mut self) {
        // One at a time: the next reading starts once this one is taken in.
        if let Some(reading) = self.take_reading() {
            self.answer_reading(&reading);
        }
    }

    /// Reads as the host does and hands the answer in.
    pub(super) fn answer_reading(&mut self, reading: &OutsideCodeReading) {
        {
            let reader = self.outside_reader.as_mut().expect("a host's reader");
            let request_text = serde_json::to_string(&reading.request).expect("JSON");
            let request = serde_json::from_str(&request_text).expect("the same request");
            let environment = &mut self.environment;
            let answer = reader
                .read(
                    request,
                    &reading.text,
                    reading.schema_json.as_deref(),
                    &mut || environment.new_id(),
                )
                .expect("a reading");
            let answer_text = serde_json::to_string(&answer).expect("JSON");
            let reading_id = reading.request.reading_id;
            assert!(self.core.deliver_code_reading(reading_id, &answer_text));
        }
    }

    /// Runs what is under way to its end.
    pub(super) fn finish(&mut self) -> Vec<Value> {
        let mut messages = Vec::new();
        loop {
            if self.outside_reader.is_some() {
                self.read_outside();
            }
            if !self.core.has_pending_work() {
                return messages;
            }
            messages.extend(self.core.run_pending_work(&mut self.environment));
        }
    }

    /// Every message of a request, its answer last.
    pub(super) fn send(&mut self, request_type: &str, payload: Value) -> Vec<Value> {
        let mut messages = self.start(request_type, payload);
        messages.extend(self.finish());
        messages
    }

    pub(super) fn call(&mut self, request_type: &str, payload: Value) -> Value {
        let messages = self.send(request_type, payload);
        result_of(answer_in(&messages))
    }

    pub(super) fn get(&mut self) -> Vec<Value> {
        let messages = self.send("dbml.get", json!({}));
        let answer = result_of(answer_in(&messages));
        self.text = answer["text"].as_str().expect("a text").to_string();
        self.text_revision = answer["text_revision"].as_u64().expect("a revision");
        messages
    }

    /// The payload that puts `new` in the place of `old`, which the text has once; an empty `old`
    /// is the end of the text.
    pub(super) fn edit_payload(&mut self, old: &str, new: &str) -> Value {
        let at = if old.is_empty() {
            self.text.len()
        } else {
            assert_eq!(self.text.matches(old).count(), 1, "{old:?}");
            self.text.find(old).expect("the old text")
        };
        let from = self.text[..at].encode_utf16().count();
        let to = from + old.encode_utf16().count();
        self.text.replace_range(at..at + old.len(), new);
        let editor_revision = self.text_revision;
        self.text_revision += 1;
        json!({
            "changes": [{ "from": from, "to": to, "insert": new }],
            "editor_revision": editor_revision,
        })
    }

    pub(super) fn replace(&mut self, old: &str, new: &str) -> Value {
        let payload = self.edit_payload(old, new);
        let answer = self.call("dbml.edit", payload);
        assert_eq!(answer["text_revision"], json!(self.text_revision));
        answer
    }

    /// Makes the edits that came from outside the editor.
    pub(super) fn take_edits(&mut self, messages: &[Value]) {
        for event in events_of(messages, "dbml.edits") {
            let mut units: Vec<u16> = self.text.encode_utf16().collect();
            for change in event["changes"].as_array().expect("changes").iter().rev() {
                let place = |name: &str| change[name].as_u64().expect("a place") as usize;
                let insert = change["insert"].as_str().expect("a text").encode_utf16();
                units.splice(place("from")..place("to"), insert);
            }
            self.text = String::from_utf16(&units).expect("whole characters");
            self.text_revision += 1;
            assert_eq!(event["text_revision"], json!(self.text_revision));
        }
    }

    /// Runs operations on the canvas as one step, and takes the edits they make in the text.
    pub(super) fn change(&mut self, operations: Value) -> Vec<Value> {
        let payload = json!({ "label": "Change", "merge_key": null, "ops": operations });
        let messages = self.send("apply", payload);
        result_of(answer_in(&messages));
        self.take_edits(&messages);
        assert_eq!(self.diagram().dbml_text.as_ref(), Some(&self.text));
        messages
    }

    /// Starts operations on the canvas; their edits come with `finish`.
    pub(super) fn start_change(&mut self, operations: Value) {
        let payload = json!({ "label": "Change", "merge_key": null, "ops": operations });
        let messages = self.start("apply", payload);
        result_of(answer_in(&messages));
        assert!(events_of(&messages, "dbml.edits").is_empty());
    }

    /// Fails when the text says something else than the diagram.
    pub(super) fn assert_text_is_the_diagram(&mut self, context: &str) {
        let diagram = self.diagram();
        let text = diagram.dbml_text.clone().expect("a text");
        let mut id_count = 0;
        let read = ReadText::new(text, diagram.dialect, &diagram.schema, &mut || {
            id_count += 1;
            format!("other-{id_count}")
        });
        let differing = differing_ids(&read.schema, &diagram.schema);
        assert!(
            !read.has_errors(),
            "{context}: {:?}\n{}",
            read.diagnostics,
            read.text
        );
        assert!(
            differing.is_empty(),
            "{context}: {differing:?}\n{}",
            read.text
        );
    }

    /// `undo` or `redo`, with the text's edits made in the editor.
    pub(super) fn step(&mut self, request_type: &str) {
        let messages = self.send(request_type, json!({}));
        result_of(answer_in(&messages));
        self.take_edits(&messages);
        assert_eq!(self.diagram().dbml_text.as_ref(), Some(&self.text));
    }

    pub(super) fn diagram(&mut self) -> Diagram {
        let open = self.core.state_for_tests().open.as_ref();
        open.expect("an open diagram").diagram.clone()
    }

    /// The diagram without its text and dates.
    pub(super) fn drawn(&mut self) -> Diagram {
        let mut diagram = self.diagram();
        diagram.dbml_text = None;
        diagram.meta.updated_at = String::new();
        diagram
    }

    pub(super) fn undo_label(&mut self) -> Option<String> {
        self.core.state_for_tests().history.status().undo_label
    }

    pub(super) fn is_unsaved(&mut self) -> bool {
        let state = self.core.state_for_tests();
        state.revision != state.saved_revision
    }

    pub(super) fn save(&mut self) -> String {
        let saved = self.call("serialize", json!({ "format": "dbtablesketch" }));
        let file_text = saved["bytes"]["$bytes"].as_str();
        // The message holds each byte as a character.
        let characters = file_text.expect("the file's bytes").chars();
        let bytes = characters.map(|byte| u8::try_from(byte).expect("a byte"));
        String::from_utf8(bytes.collect()).expect("a file")
    }
}

/// What an editor shows of a diagram never edited in code.
pub(super) fn shown_code(diagram: &Diagram) -> String {
    format!("{SYNTAX_COMMENT}\n{}", write_dbml(&diagram.schema))
}

/// The last answer; the issues of an edit come after it.
pub(super) fn answer_in(messages: &[Value]) -> &Value {
    let mut answers = messages.iter().rev();
    let answer = answers.find(|message| message["event"].is_null());
    answer.expect("an answer")
}

pub(super) fn result_of(answer: &Value) -> Value {
    assert_eq!(answer["ok"], json!(true), "{answer}");
    answer["result"].clone()
}

pub(super) fn events_of<'messages>(
    messages: &'messages [Value],
    event: &str,
) -> Vec<&'messages Value> {
    let of_kind = messages.iter().filter(|message| message["event"] == event);
    of_kind.map(|message| &message["payload"]).collect()
}

pub(super) fn table_id(diagram: &Diagram, name: &str) -> String {
    let table = diagram
        .schema
        .tables
        .iter()
        .find(|table| table.name == name);
    table.expect(name).id.clone()
}

/// Fails when a table, or a note, stands on top of another one.
fn assert_nothing_overlaps(diagram: &Diagram) {
    let entries = IndexEntries::new(diagram, ViewOptions::default());
    let tables = diagram.schema.tables.iter().map(|table| &table.id);
    let ids = tables.chain(diagram.schema.notes.iter().map(|note| &note.id));
    let boxes: Vec<_> = ids.filter_map(|id| entries.entry_for(id)).collect();
    for (place, one) in boxes.iter().enumerate() {
        for other in &boxes[place + 1..] {
            let is_apart = one.x + one.w <= other.x
                || other.x + other.w <= one.x
                || one.y + one.h <= other.y
                || other.y + other.h <= one.y;
            assert!(is_apart, "{} is on top of {}", one.name, other.name);
        }
    }
}

#[test]
fn a_diagram_without_a_text_shows_the_writers_and_keeps_none() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, SHOP);
        let mut diagram = editor.diagram();
        diagram.dbml_text = None;
        let file_text = serde_json::to_string(&diagram).expect("a file");
        editor.open_file(&file_text);
        let messages = editor.get();
        assert_eq!(editor.text, shown_code(&diagram));
        let answer = result_of(answer_in(&messages));
        assert_eq!(answer["diagnostics"], json!([]));
        assert_eq!(editor.diagram().dbml_text, None);
        assert!(!editor.is_unsaved());

        // A change on the canvas is in the next text, and an edit of the old one is refused.
        let old_revision = editor.text_revision;
        let id = table_id(&diagram, "orders");
        let rename = json!({ "op": "table.update", "id": id, "set": { "name": "sales" } });
        editor.call(
            "apply",
            json!({ "label": "Rename", "merge_key": null, "ops": [rename] }),
        );
        let refused = editor.send(
            "dbml.edit",
            json!({ "changes": [], "editor_revision": old_revision }),
        );
        assert_eq!(answer_in(&refused)["error"]["code"], "conflict");
        editor.get();
        assert!(editor.text.contains("Table sales"), "{}", editor.text);
        editor.replace("Table sales", "Table bills");
        editor.replace("Ref: sales.", "Ref: bills.");
        assert_eq!(table_id(&editor.diagram(), "bills"), id);
    }
}

// AC: CM-03.5
#[test]
fn an_edit_is_one_undo_step_that_keeps_ids_and_places() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, SHOP);
        let (text_before, before) = (editor.text.clone(), editor.drawn());
        editor.replace("Table customers", "Table clients");
        // A name used in two places is typed in two edits: between them the `Ref` is an error.
        assert_eq!(editor.drawn(), before);
        let answer = editor.replace("customers.id", "clients.id");
        assert_eq!(answer["errors"], json!([]));
        let after = editor.drawn();
        assert_eq!(table_id(&after, "clients"), table_id(&before, "customers"));
        assert_eq!(after.layout, before.layout);
        assert_eq!(after.schema.relationships, before.schema.relationships);
        assert_eq!(editor.undo_label().as_deref(), Some("Edit code"));

        let text_after = editor.text.clone();
        for _ in 0..2 {
            editor.step("undo");
            assert_eq!(editor.text, text_before);
            assert_eq!(editor.drawn(), before);
            editor.step("redo");
            assert_eq!(editor.text, text_after);
            assert_eq!(editor.drawn(), after);
        }
        editor.replace("  customer_id int\n", "  customer_id int\n  total int\n");
        assert_eq!(editor.diagram().schema.tables[1].columns.len(), 3);
    }
}

#[test]
fn the_changed_event_names_what_the_text_changed() {
    let mut editor = Editor::with_text(true, SHOP);
    let before = editor.diagram();
    let payload = editor.edit_payload("  name text", "  name varchar");
    let messages = editor.send("dbml.edit", payload);
    let changed = events_of(&messages, "changed");
    let [changed] = changed[..] else {
        panic!("one change: {messages:?}");
    };
    let customers = &before.schema.tables[0];
    assert_eq!(
        changed["ids"],
        json!([customers.id, customers.columns[1].id])
    );
    assert_eq!(changed["schema_changed"], json!(true));

    let payload = editor.edit_payload("  name varchar // shown on the bill\n", "");
    let messages = editor.send("dbml.edit", payload);
    let changed = events_of(&messages, "changed")[0];
    assert_eq!(changed["removed"], json!([customers.columns[1].id]));
}

#[test]
fn the_issues_of_an_edit_come_after_its_answer_and_before_the_next_request() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, SHOP);
        let payload = editor.edit_payload("Table orders {", "Table orphans {\n}\n\nTable orders {");
        let messages = editor.send("dbml.edit", payload);
        let answered_at = messages.iter().position(|message| message["ok"] == true);
        let issues_at = messages
            .iter()
            .position(|message| message["event"] == "issues");
        assert!(
            answered_at.is_some() && answered_at < issues_at,
            "{messages:?}"
        );

        // A request that is there first meets them too.
        let payload = editor.edit_payload("Table orphans {\n}\n\n", "");
        editor.start("dbml.edit", payload);
        while !editor.core.state_for_tests().are_issues_due() {
            if is_outside {
                editor.read_outside();
            }
            editor.core.run_pending_work(&mut editor.environment);
        }
        let messages = editor.send("validate", json!({}));
        assert_eq!(messages[0]["event"], "issues");
        let found = result_of(answer_in(&messages));
        assert!(!found.to_string().contains("orphans"));
    }
}

// AC: CM-03.7
#[test]
fn a_comment_is_kept_without_an_undo_step_and_has_to_be_saved() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, SHOP);
        editor.save();
        let (before, steps) = (editor.drawn(), editor.undo_label());
        assert!(!editor.is_unsaved());
        editor.replace("// The shop\n", "// The shop 🛒\n\n\n");
        assert!(editor.is_unsaved());
        assert_eq!(editor.drawn(), before);
        assert_eq!(editor.undo_label(), steps);
        let saved = editor.save();
        let text = editor.text.clone();
        let read = read_document(saved.as_bytes()).expect("a diagram");
        assert_eq!(read.diagram.dbml_text.as_ref(), Some(&text));

        // Opened again, the text is there byte for byte and nothing has to be saved.
        editor.open_file(&saved);
        let messages = editor.get();
        assert!(events_of(&messages, "dbml.rewritten").is_empty());
        assert_eq!(editor.text, text);
        assert!(!editor.is_unsaved());
    }
}

#[test]
fn a_broken_text_changes_nothing_and_is_kept() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, SHOP);
        let (text_before, before) = (editor.text.clone(), editor.drawn());
        let answer = editor.replace(
            "  customer_id int\n}",
            "  customer_id int\n  paid boolean\n",
        );
        assert_ne!(answer["errors"], json!([]));
        assert_eq!(editor.drawn(), before);
        let text = editor.text.clone();
        assert_eq!(editor.diagram().dbml_text, Some(text));
        assert!(editor.is_unsaved());

        // CM-05.5: what was typed meanwhile comes with the brace.
        editor.replace("  name text", "  name text\n  email text");
        assert_eq!(editor.drawn(), before);
        let answer = editor.replace("  paid boolean\n", "  paid boolean\n}\n");
        assert_eq!(answer["errors"], json!([]));
        let tables = editor.diagram().schema.tables;
        let column_counts: Vec<usize> = tables.iter().map(|table| table.columns.len()).collect();
        assert_eq!(column_counts, [3, 3]);
        // One step takes all of it back, to the text that was good.
        editor.step("undo");
        assert_eq!(editor.text, text_before);
        assert_eq!(editor.drawn(), before);
    }
}

#[test]
fn undo_and_redo_leave_comments_typed_since() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, SHOP);
        editor.replace("// The shop\n", "// The shop\n// Ask Ada\n");
        editor.replace("  name text", "  full_name text");
        editor.replace("Table orders {", "// Paid ones\nTable orders {");
        editor.replace("Table orders", "Table sales");
        editor.replace("Ref: orders.", "Ref: sales.");
        editor.replace("// shown on the bill", "// shown on every bill");
        let (last_text, last) = (editor.text.clone(), editor.drawn());

        editor.step("undo");
        editor.step("undo");
        for kept in [
            "// Ask Ada",
            "// Paid ones",
            "  name text // shown on every bill",
        ] {
            assert!(editor.text.contains(kept), "{kept}: {}", editor.text);
        }
        assert!(editor.text.contains("Table orders"));
        editor.replace("// Ask Ada", "// Ask Grace");
        editor.step("redo");
        editor.step("redo");
        assert_eq!(editor.text, last_text.replace("Ada", "Grace"));
        assert_eq!(editor.drawn(), last);
        let answer = editor.replace("", "// end\n");
        assert_eq!(answer["errors"], json!([]));
        assert_eq!(editor.drawn(), last);
    }
}

#[test]
fn a_new_table_goes_beside_what_it_belongs_to_and_nothing_else_moves() {
    let mut editor = Editor::with_text(true, SHOP);
    let mut names: BTreeSet<String> = BTreeSet::new();
    for number in 0..12 {
        let before = editor.diagram();
        let name = format!("table_{number}");
        let target = if number % 3 == 0 {
            "customers"
        } else {
            "orders"
        };
        editor.replace(
            "",
            &format!("Table {name} {{\n  id int [pk]\n  other int [ref: > {target}.id]\n}}\n"),
        );
        names.insert(name.clone());
        let after = editor.diagram();
        for (id, place) in &before.layout.tables {
            assert_eq!(after.layout.tables.get(id), Some(place));
        }
        assert_nothing_overlaps(&after);
        if number == 0 {
            let new = &after.layout.tables[&table_id(&after, &name)];
            let customers = &after.layout.tables[&table_id(&after, "customers")];
            let far = (new.x - customers.x).abs() + (new.y - customers.y).abs();
            assert!(far < 1_000.0, "{name} is {far} away");
        }
    }
    // A group around tables that are there, one with a new table, notes and an empty group.
    editor.replace("", "TableGroup sales {\n  customers\n  orders\n}\n");
    editor.replace(
        "",
        "Table prices {\n  id int\n}\nNote hint {\n  'Look'\n}\nNote two { 'b' }\n",
    );
    editor.replace(
        "  orders\n}\n",
        "  orders\n  coupons\n}\n\nTable coupons {\n  id int\n}\n",
    );
    editor.replace("", "TableGroup later {\n}\n");
    let after = editor.diagram();
    assert_nothing_overlaps(&after);
    assert_eq!(after.layout.tables.len(), names.len() + 4);
    assert_eq!(after.layout.groups.len(), 2);
    assert_eq!(after.layout.notes.len(), 2);

    // What the text takes away leaves no place behind, and undo brings the place back.
    editor.replace("Note hint {\n  'Look'\n}\n", "");
    assert_eq!(editor.diagram().layout.notes.len(), 1);
    editor.step("undo");
    assert_eq!(editor.diagram().layout, after.layout);
}

#[test]
fn new_objects_stand_on_the_grid_of_the_canvas() {
    let mut editor = Editor::new(true);
    editor.get();
    let mut payload = editor.edit_payload("", SHOP);
    payload["snap_step"] = json!(20);
    editor.call("dbml.edit", payload);
    for place in editor.diagram().layout.tables.values() {
        assert_eq!((place.x % 20.0, place.y % 20.0), (0.0, 0.0));
    }
}

#[test]
fn a_line_shaped_by_hand_turns_with_its_relationship() {
    let text = SHOP.replace("customer_id > customers.id", "customer_id - customers.id");
    let mut editor = Editor::with_text(false, &text);
    let id = editor.diagram().schema.relationships[0].id.clone();
    let route = |from: &str, to: &str, xs: [f64; 2]| json!({ "from_side": from, "to_side": to, "vertical_xs": xs, "horizontal_ys": [5.0] });
    let shape = route("left", "right", [1.0, 2.0]);
    let layout = serde_json::from_value(json!({ "route": shape })).expect("a line");
    let open = editor.core.state_for_tests().open.as_mut();
    let layouts = &mut open.expect("a diagram").diagram.layout.relationships;
    layouts.insert(id.clone(), layout);
    editor.replace(
        "Ref: orders.customer_id - customers.id",
        "Ref: customers.id - orders.customer_id",
    );
    let after = editor.diagram();
    assert_eq!(after.schema.relationships[0].id, id);
    let turned = json!({ "route": route("right", "left", [2.0, 1.0]) });
    assert_eq!(json!(after.layout.relationships[&id]), turned);
}

// AC: CM-03.8
#[test]
fn a_project_names_the_diagram_and_never_changes_its_dialect() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, SHOP);
        editor.replace(
            "// The shop\n",
            "Project web_shop {\n  database_type: 'MySQL'\n  Note: 'Sells things'\n}\n",
        );
        let diagram = editor.diagram();
        assert_eq!(diagram.name, "web_shop");
        assert_eq!(diagram.description, "Sells things");
        assert_eq!(diagram.dialect.display_name(), "PostgreSQL");
        let messages = editor.get();
        let answer = result_of(answer_in(&messages));
        assert_eq!(
            answer["diagnostics"][0]["message"],
            "This diagram is PostgreSQL. Change the dialect in Diagram settings."
        );
        assert_eq!(answer["diagnostics"][0]["severity"], "notice");

        // Leaving the note out empties the description; leaving the project out says nothing.
        editor.replace("  Note: 'Sells things'\n", "");
        assert_eq!(editor.diagram().description, "");
        editor.step("undo");
        assert_eq!(editor.diagram().description, "Sells things");
        editor.replace(
            "Project web_shop {\n  database_type: 'MySQL'\n  Note: 'Sells things'\n}\n",
            "",
        );
        assert_eq!(editor.diagram().name, "web_shop");
        assert_eq!(editor.diagram().description, "Sells things");
    }
}

// AC: CM-03.7
#[test]
fn a_kept_text_of_another_schema_is_written_again_with_a_warning() {
    for is_outside in [false, true] {
        let mut same = Editor::open(is_outside, BLOG_WITH_TEXT);
        let kept = same.diagram().dbml_text.expect("a text");
        let messages = same.get();
        assert!(events_of(&messages, "dbml.rewritten").is_empty());
        assert_eq!(same.text, kept);
        assert!(!same.is_unsaved());

        let mut diagram = same.diagram();
        diagram.schema.tables[0].name = "renamed_elsewhere".to_string();
        let file_text = serde_json::to_string(&diagram).expect("a file");
        let mut other = Editor::open(is_outside, &file_text);
        let messages = other.get();
        let warnings = events_of(&messages, "dbml.rewritten");
        assert_eq!(warnings.len(), 1);
        assert!(
            warnings[0]["message"]
                .as_str()
                .expect("words")
                .contains("written again")
        );
        assert_eq!(other.text, write_dbml(&diagram.schema));
        assert_eq!(other.diagram().schema, diagram.schema);
        assert!(other.is_unsaved());
        let messages = other.get();
        assert!(events_of(&messages, "dbml.rewritten").is_empty());

        // A table the text does not have is no other order either.
        let mut diagram = same.diagram();
        diagram.dbml_text = Some(String::new());
        let file_text = serde_json::to_string(&diagram).expect("a file");
        let mut without_tables = Editor::open(is_outside, &file_text);
        let messages = without_tables.get();
        assert_eq!(events_of(&messages, "dbml.rewritten").len(), 1);
        assert_eq!(without_tables.diagram().schema, diagram.schema);

        // Only the order differs: the text says the same.
        let mut diagram = same.diagram();
        diagram.schema.tables.reverse();
        let file_text = serde_json::to_string(&diagram).expect("a file");
        let mut turned = Editor::open(is_outside, &file_text);
        turned.get();
        assert_eq!(turned.text, kept);
        turned.replace("", "// nothing new\n");
        assert_eq!(turned.diagram().schema, diagram.schema);
        assert_eq!(turned.undo_label(), None);

        // A text with errors may be one that is being written: it stays.
        let mut diagram = same.diagram();
        diagram.dbml_text = Some(format!("{kept}\nTable half {{"));
        let file_text = serde_json::to_string(&diagram).expect("a file");
        let mut broken = Editor::open(is_outside, &file_text);
        broken.get();
        assert_eq!(broken.diagram().dbml_text, diagram.dbml_text);
        broken.replace("Table half {", "Table half {\n  id int\n}");
        assert_eq!(
            broken.diagram().schema.tables.len(),
            diagram.schema.tables.len() + 1
        );
    }
}

#[test]
fn edits_that_do_not_fit_the_text_are_refused() {
    let mut editor = Editor::with_text(false, SHOP);
    let before = editor.diagram();
    let revision = editor.text_revision;
    for (changes, editor_revision, code) in [
        (json!([]), revision - 1, "conflict"),
        (json!([]), revision + 1, "conflict"),
        (
            json!([{ "from": 5, "to": 2, "insert": "" }]),
            revision,
            "invalid_request",
        ),
        (
            json!([{ "from": 0, "to": 9999, "insert": "" }]),
            revision,
            "invalid_request",
        ),
        (
            json!([{ "from": -1, "to": 0, "insert": "" }]),
            revision,
            "invalid_request",
        ),
        (json!("x"), revision, "invalid_request"),
    ] {
        let payload = json!({ "changes": changes, "editor_revision": editor_revision });
        let messages = editor.send("dbml.edit", payload);
        assert_eq!(answer_in(&messages)["error"]["code"], code);
    }
    assert_eq!(editor.diagram(), before);
}

#[test]
fn a_reader_that_stops_loses_neither_text_nor_diagram() {
    let mut editor = Editor::with_text(true, SHOP);
    assert_eq!(editor.sent_schemas, 1, "an edit sends no schema");
    let before = editor.drawn();
    let payload = editor.edit_payload("  name text", "  name text\n  email text");
    assert!(
        editor
            .start("dbml.edit", payload)
            .iter()
            .all(|message| message["id"].is_null())
    );
    let reading = editor.take_reading().expect("a reading");
    let stopped = CoreFailure::new(ErrorCode::Internal, "The reader stopped");
    let reading_id = reading.request.reading_id;
    assert!(
        editor
            .core
            .deliver_code_reading_failure(reading_id, stopped)
    );
    let messages = editor.core.run_pending_work(&mut editor.environment);
    let answer = answer_in(&messages);
    assert_eq!(answer["error"]["message"], "The reader stopped");
    let text = editor.text.clone();
    assert_eq!(editor.diagram().dbml_text, Some(text));
    assert_eq!(editor.drawn(), before);
    assert!(editor.is_unsaved());

    // A new reader starts from the schema and brings the diagram up to date.
    editor.outside_reader = Some(CodeReader::new());
    editor.replace("// The shop\n", "// The shop, again\n");
    assert_eq!(editor.sent_schemas, 2);
    assert_eq!(editor.diagram().schema.tables[0].columns.len(), 3);

    // One that was replaced without a word asks for the schema by itself.
    editor.outside_reader = Some(CodeReader::new());
    editor.replace("  email text", "  mail text");
    assert_eq!(editor.sent_schemas, 3);
    assert_eq!(editor.diagram().schema.tables[0].columns[2].name, "mail");
}

#[test]
fn the_text_is_given_when_it_cannot_be_read() {
    let mut editor = Editor::open(true, BLOG_WITH_TEXT);
    let before = editor.diagram();
    editor.start("dbml.get", json!({}));
    let reading = editor.take_reading().expect("a reading");
    let failure = CoreFailure::new(ErrorCode::Internal, "not loaded");
    let reading_id = reading.request.reading_id;
    editor
        .core
        .deliver_code_reading_failure(reading_id, failure);
    let messages = editor.core.run_pending_work(&mut editor.environment);
    let answer = result_of(answer_in(&messages));
    assert_eq!(answer["text"].as_str(), before.dbml_text.as_deref());
    assert_eq!(answer["diagnostics"], Value::Null);
    assert_eq!(editor.diagram(), before);
}

#[test]
fn edits_sent_while_a_reading_runs_are_read_together_after_it() {
    let mut editor = Editor::with_text(true, SHOP);
    let first = editor.edit_payload("  name text", "  name text\n  email text");
    editor.start("dbml.edit", first);
    let reading = editor.take_reading().expect("a reading");
    for (old, new) in [
        ("  email text", "  mail text"),
        ("Table orders", "// x\nTable orders"),
    ] {
        let payload = editor.edit_payload(old, new);
        editor.start("dbml.edit", payload);
        assert_eq!(editor.take_reading(), None, "one reading at a time");
    }
    let reader = editor.outside_reader.as_mut().expect("a reader");
    let answer = reader
        .read(reading.request.clone(), &reading.text, None, &mut || {
            "new-column".to_string()
        })
        .expect("a reading");
    let answer_text = serde_json::to_string(&answer).expect("JSON");
    editor
        .core
        .deliver_code_reading(reading.request.reading_id, &answer_text);
    let messages = editor.finish();
    let answers = messages.iter().filter(|message| message["ok"] == true);
    assert_eq!(answers.count(), 3);
    assert_eq!(editor.diagram().schema.tables[0].columns[2].name, "mail");
    // Read together, they are one step.
    editor.step("undo");
    assert_eq!(editor.diagram().schema.tables[0].columns[2].name, "email");
}

#[test]
fn an_undo_while_a_reading_runs_wins_over_what_it_read() {
    let mut editor = Editor::with_text(true, SHOP);
    editor.replace("  name text", "  full_name text");
    let payload = editor.edit_payload("Table orders {", "Table orders {\n  total int");
    editor.start("dbml.edit", payload);
    let reading = editor.take_reading().expect("a reading");
    let mut messages = editor.start("undo", json!({}));
    let edits = events_of(&messages, "dbml.edits");
    assert_eq!(edits.len(), 1);
    editor.text = editor.text.replace("full_name", "name");
    editor.text_revision += 1;
    let reader = editor.outside_reader.as_mut().expect("a reader");
    let answer = reader
        .read(reading.request.clone(), &reading.text, None, &mut || {
            "new-column".to_string()
        })
        .expect("a reading");
    let answer_text = serde_json::to_string(&answer).expect("JSON");
    editor
        .core
        .deliver_code_reading(reading.request.reading_id, &answer_text);
    messages = editor.finish();
    assert_eq!(answer_in(&messages)["ok"], true);
    let diagram = editor.diagram();
    assert_eq!(diagram.dbml_text.as_ref(), Some(&editor.text));
    assert_eq!(diagram.schema.tables[0].columns[1].name, "name");
    assert_eq!(diagram.schema.tables[1].columns.len(), 3);
}

#[test]
fn a_reading_ends_with_its_diagram() {
    let mut editor = Editor::with_text(true, SHOP);
    let payload = editor.edit_payload("  name text", "  name int");
    editor.start("dbml.edit", payload);
    let reading = editor.take_reading().expect("a reading");
    let messages = editor.send("new", json!({ "name": "Other", "dialect": "mysql" }));
    let cancelled = messages
        .iter()
        .filter(|message| message["error"]["code"] == "cancelled");
    assert_eq!(cancelled.count(), 1);
    let failure = CoreFailure::new(ErrorCode::Internal, "late");
    let reading_id = reading.request.reading_id;
    assert!(
        !editor
            .core
            .deliver_code_reading_failure(reading_id, failure)
    );
    editor.get();
    let shown = shown_code(&editor.diagram());
    assert_eq!(editor.text, shown);
}

/// Numbers that look random and are the same every run.
struct Numbers(u64);

impl Numbers {
    fn below(&mut self, limit: usize) -> usize {
        self.0 = self
            .0
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963);
        (self.0 >> 33) as usize % limit
    }
}

#[test]
fn any_row_of_edits_undone_and_redone_ends_where_it_was() {
    let mut step_count = 0;
    for seed in 0..150 {
        let mut numbers = Numbers(seed);
        let mut editor = Editor::with_text(seed % 2 == 0, SHOP);
        // Opened again, so no step holds the whole text.
        let saved = editor.save();
        editor.open_file(&saved);
        editor.get();
        let first = editor.drawn();
        for number in 0..25 {
            let lines: Vec<String> = editor.text.lines().map(str::to_string).collect();
            if lines.is_empty() {
                break;
            }
            let place = numbers.below(lines.len());
            let offset: usize = lines[..place].iter().map(|line| line.len() + 1).sum();
            let line = &lines[place];
            let (removed, insert) = match numbers.below(7) {
                0 => (0, format!("// comment {number} é😀\n")),
                1 => (0, format!("Table table_{number} {{\n  id int\n}}\n")),
                2 => (0, format!("  column_{number} int\n")),
                3 => (line.len() + 1, String::new()),
                4 => (line.len(), line.replace("int", "text")),
                5 => (line.len(), line.replace("id", "key")),
                _ => (0, format!("Note note_{number} {{ 'x' }}\n")),
            };
            let removed_text = editor.text[offset..offset + removed].to_string();
            let from = editor.text[..offset].encode_utf16().count();
            let to = from + editor.text[offset..offset + removed].encode_utf16().count();
            editor.text.replace_range(offset..offset + removed, &insert);
            let payload = json!({
                "changes": [{ "from": from, "to": to, "insert": insert }],
                "editor_revision": editor.text_revision,
            });
            let answer = editor.call("dbml.edit", payload);
            // An edit that changes nothing leaves the revision.
            editor.text_revision = answer["text_revision"].as_u64().expect("a revision");
            let diagram = editor.diagram();
            assert_eq!(diagram.dbml_text.as_ref(), Some(&editor.text));
            if answer["errors"] == json!([]) {
                let read = map_to_schema(&parse(&editor.text), diagram.dialect).schema;
                assert_eq!(
                    write_dbml(&diagram.schema),
                    write_dbml(&read),
                    "seed {seed}"
                );
            } else if numbers.below(12) > 0 {
                // Most mistakes are taken back by typing, or no text would read for long.
                editor
                    .text
                    .replace_range(offset..offset + insert.len(), &removed_text);
                let to = from + insert.encode_utf16().count();
                let payload = json!({
                    "changes": [{ "from": from, "to": to, "insert": removed_text }],
                    "editor_revision": editor.text_revision,
                });
                let answer = editor.call("dbml.edit", payload);
                editor.text_revision = answer["text_revision"].as_u64().expect("a revision");
            }
            if numbers.below(6) == 0 && editor.undo_label().is_some() {
                editor.step("undo");
                if numbers.below(2) == 0 {
                    editor.step("redo");
                }
            }
        }
        let last = editor.drawn();
        let mut steps = 0;
        while editor.undo_label().is_some() {
            editor.step("undo");
            steps += 1;
        }
        assert_eq!(editor.drawn(), first, "seed {seed}");
        for _ in 0..steps {
            editor.step("redo");
        }
        assert_eq!(editor.drawn(), last, "seed {seed}");
        step_count += steps;
    }
    assert!(step_count > 300, "only {step_count} steps");
}

pub(super) fn rename_table(editor: &mut Editor, old: &str, new: &str) -> Value {
    let id = table_id(&editor.diagram(), old);
    json!([{ "op": "table.update", "id": id, "set": { "name": new } }])
}

pub(super) fn delete_table(editor: &mut Editor, name: &str) -> Value {
    json!([{ "op": "table.delete", "id": table_id(&editor.diagram(), name) }])
}

/// An editor whose diagram was opened from a file with a kept text.
pub(super) fn opened_shop(is_outside: bool) -> Editor {
    let mut editor = Editor::with_text(is_outside, SHOP);
    let saved = editor.save();
    editor.open_file(&saved);
    editor
}

// AC: CM-04.1
#[test]
fn a_change_on_the_canvas_is_answered_first_and_then_changes_its_lines() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, SHOP);
        let operations = rename_table(&mut editor, "customers", "clients");
        let messages = editor.change(operations);
        let answered_at = messages.iter().position(|message| message["ok"] == true);
        let edited_at = messages
            .iter()
            .position(|message| message["event"] == "dbml.edits");
        assert!(answered_at < edited_at, "{messages:?}");
        assert_eq!(events_of(&messages, "dbml.diagnostics").len(), 1);
        assert_eq!(
            editor.text,
            SHOP.replace("Table customers", "Table clients")
                .replace("customers.id", "clients.id")
        );
        assert_eq!(
            editor.sent_schemas,
            usize::from(is_outside),
            "an edit sends no schema"
        );

        // The editor goes on from there.
        let answer = editor.replace("  name text", "  full_name text");
        assert_eq!(answer["errors"], json!([]));
        assert_eq!(editor.diagram().schema.tables[0].name, "clients");
        editor.assert_text_is_the_diagram("typed after a change");
    }
}

// AC: CM-04.2
#[test]
fn undo_brings_a_deleted_table_back_with_its_comments() {
    for is_outside in [false, true] {
        let mut editor = Editor::with_text(is_outside, SHOP);
        let before = editor.drawn();
        let operations = delete_table(&mut editor, "customers");
        editor.change(operations);
        let (text_after, after) = (editor.text.clone(), editor.drawn());
        assert_eq!(
            text_after,
            "\nTable orders {\n  id int [pk]\n  customer_id int\n}\n\n"
        );
        for _ in 0..2 {
            editor.step("undo");
            assert_eq!(editor.text, SHOP);
            assert_eq!(editor.drawn(), before);
            editor.step("redo");
            assert_eq!(editor.text, text_after);
            assert_eq!(editor.drawn(), after);
        }
        // The step before it, made by typing, follows too.
        editor.step("undo");
        editor.step("undo");
        assert_eq!(editor.text, format!("{SYNTAX_COMMENT}\n"));
        assert_eq!(editor.diagram().schema.tables.len(), 0);
        assert_eq!(editor.sent_schemas, usize::from(is_outside));
    }
}

// AC: CM-04.4
#[test]
fn moving_and_collapsing_change_no_byte_of_the_text() {
    let mut editor = Editor::with_text(true, SHOP);
    let id = table_id(&editor.diagram(), "orders");
    let revision = editor.text_revision;
    for operation in [
        json!({ "op": "layout.move", "moves": [{ "id": id, "x": 900, "y": 40 }] }),
        json!({ "op": "layout.collapse", "ids": [id], "collapsed": true }),
    ] {
        let payload = json!({ "label": "Move", "merge_key": null, "ops": [operation] });
        let messages = editor.start("apply", payload);
        result_of(answer_in(&messages));
        assert_eq!(editor.take_reading(), None, "nothing to read or write");
        assert!(events_of(&messages, "dbml.edits").is_empty());
        editor.finish();
        editor.step("undo");
        editor.step("redo");
    }
    assert_eq!(editor.text, SHOP);
    assert_eq!(editor.core.state_for_tests().code.text_revision, revision);
}

#[test]
fn changes_made_while_the_text_follows_keep_steps_of_their_own() {
    let mut editor = Editor::with_text(true, SHOP);
    let operations = rename_table(&mut editor, "customers", "clients");
    editor.start_change(operations);
    let reading = editor.take_reading().expect("the first change");
    for (old, new) in [("orders", "sales"), ("clients", "buyers")] {
        let operations = rename_table(&mut editor, old, new);
        editor.start_change(operations);
        assert_eq!(editor.take_reading(), None, "one at a time");
    }
    editor.answer_reading(&reading);
    let messages = editor.finish();
    // The two that waited come as one event.
    assert_eq!(events_of(&messages, "dbml.edits").len(), 2);
    editor.take_edits(&messages);
    let renamed = |customers: &str, orders: &str| {
        SHOP.replace("customers", customers)
            .replace("orders", orders)
    };
    assert_eq!(editor.text, renamed("buyers", "sales"));
    editor.step("undo");
    assert_eq!(editor.text, renamed("clients", "sales"));
    editor.step("undo");
    assert_eq!(editor.text, renamed("clients", "orders"));
    editor.step("undo");
    assert_eq!(editor.text, SHOP);
    assert_eq!(editor.sent_schemas, 1);
}

#[test]
fn an_undo_that_comes_before_the_edits_still_brings_every_comment_back() {
    for taken_first in [false, true] {
        let mut editor = Editor::with_text(true, SHOP);
        let before = editor.drawn();
        let operations = delete_table(&mut editor, "customers");
        editor.start_change(operations);
        let reading = taken_first.then(|| editor.take_reading().expect("the change"));
        let messages = editor.start("undo", json!({}));
        result_of(answer_in(&messages));
        // A new step drops the undone one from the history before its edits are there.
        let operations = rename_table(&mut editor, "orders", "sales");
        editor.start_change(operations);
        if let Some(reading) = reading {
            editor.answer_reading(&reading);
        }
        let messages = editor.finish();
        editor.take_edits(&messages);
        assert_eq!(editor.text, SHOP.replace("orders", "sales"));
        editor.step("undo");
        assert_eq!(editor.text, SHOP);
        assert_eq!(editor.drawn(), before);
    }
}

// The core's side of CM-04.6.
#[test]
fn typing_while_the_text_follows_loses_neither() {
    let mut editor = Editor::with_text(true, SHOP);
    let operations = rename_table(&mut editor, "customers", "clients");
    editor.start_change(operations);
    let reading = editor.take_reading().expect("the change");
    let payload = editor.edit_payload("  customer_id int\n", "  customer_id int\n  total int\n");
    editor.start("dbml.edit", payload);
    editor.answer_reading(&reading);
    let messages = editor.finish();
    editor.take_edits(&messages);
    assert_eq!(answer_in(&messages)["ok"], true);
    let expected = SHOP
        .replace("customers", "clients")
        .replace("  customer_id int\n", "  customer_id int\n  total int\n");
    assert_eq!(editor.text, expected);
    let tables = editor.diagram().schema.tables;
    assert_eq!(
        (tables[0].name.as_str(), tables[1].columns.len()),
        ("clients", 3)
    );

    // The other way round: the change comes while the typed text is read.
    let payload = editor.edit_payload("  total int\n", "  total int\n  paid int\n");
    editor.start("dbml.edit", payload);
    let reading = editor.take_reading().expect("the typed text");
    let operations = rename_table(&mut editor, "orders", "sales");
    editor.start_change(operations);
    editor.answer_reading(&reading);
    let messages = editor.finish();
    editor.take_edits(&messages);
    let tables = editor.diagram().schema.tables;
    assert_eq!(
        (tables[1].name.as_str(), tables[1].columns.len()),
        ("sales", 4)
    );
    editor.assert_text_is_the_diagram("typed and changed");
    // Typed last, so it is the last step.
    editor.step("undo");
    assert_eq!(editor.diagram().schema.tables[1].columns.len(), 3);
    editor.step("undo");
    assert_eq!(editor.text, expected);
}

#[test]
fn what_was_typed_wins_where_both_change_one_place() {
    let mut editor = Editor::with_text(true, SHOP);
    let payload = editor.edit_payload(
        "Table orders {\n  id int [pk]",
        "Table bills {\n  id int [pk]",
    );
    editor.start("dbml.edit", payload);
    let payload = editor.edit_payload("Ref: orders.", "Ref: bills.");
    editor.start("dbml.edit", payload);
    let operations = rename_table(&mut editor, "orders", "sales");
    editor.start_change(operations);
    let messages = editor.finish();
    editor.take_edits(&messages);
    assert_eq!(editor.text, SHOP.replace("orders", "bills"));
    assert_eq!(editor.diagram().schema.tables[1].name, "bills");
    editor.assert_text_is_the_diagram("both renamed");
}

#[test]
fn a_change_before_the_code_is_opened_keeps_the_comments() {
    for is_outside in [false, true] {
        let mut editor = opened_shop(is_outside);
        let sent_schemas = editor.sent_schemas;
        for (old, new) in [("customers", "clients"), ("orders", "sales")] {
            let operations = rename_table(&mut editor, old, new);
            let payload = json!({ "label": "Change", "merge_key": null, "ops": operations });
            let messages = editor.send("apply", payload);
            result_of(answer_in(&messages));
        }
        assert_eq!(
            editor.sent_schemas, sent_schemas,
            "nothing is read before it is asked for"
        );
        let messages = editor.get();
        assert!(events_of(&messages, "dbml.rewritten").is_empty());
        let expected = SHOP
            .replace("customers", "clients")
            .replace("orders", "sales");
        assert_eq!(editor.text, expected);
        editor.step("undo");
        editor.step("undo");
        assert_eq!(editor.text, SHOP);

        // A text that never was the diagram's is still written again (CM-03.7).
        let mut diagram = editor.diagram();
        diagram.schema.tables[0].name = "elsewhere".to_string();
        editor.open_file(&serde_json::to_string(&diagram).expect("a file"));
        let operations = rename_table(&mut editor, "orders", "sales");
        editor.call(
            "apply",
            json!({ "label": "Change", "merge_key": null, "ops": operations }),
        );
        let messages = editor.get();
        assert_eq!(events_of(&messages, "dbml.rewritten").len(), 1);
        let diagram = editor.diagram();
        assert_eq!(editor.text, write_dbml(&diagram.schema));
    }
}

#[test]
fn a_new_reader_or_one_that_fails_leaves_the_change_to_the_next_chance() {
    let mut editor = Editor::with_text(true, SHOP);
    editor.outside_reader = Some(CodeReader::new());
    let operations = rename_table(&mut editor, "customers", "clients");
    editor.change(operations);
    let expected = SHOP.replace("customers", "clients");
    assert_eq!(editor.text, expected);

    let operations = rename_table(&mut editor, "orders", "sales");
    editor.start_change(operations);
    let reading = editor.take_reading().expect("the change");
    let failure = CoreFailure::new(ErrorCode::Internal, "not loaded");
    let reading_id = reading.request.reading_id;
    assert!(
        editor
            .core
            .deliver_code_reading_failure(reading_id, failure)
    );
    editor.core.run_pending_work(&mut editor.environment);
    assert_eq!(
        editor.take_reading(),
        None,
        "it does not try again by itself"
    );
    assert_eq!(editor.diagram().dbml_text.as_ref(), Some(&expected));
    let messages = editor.send("dbml.get", json!({}));
    let answer = result_of(answer_in(&messages));
    assert_eq!(answer["text"], json!(expected.replace("orders", "sales")));
}

#[test]
fn any_row_of_changes_and_typing_leaves_a_text_that_says_the_diagram() {
    let mut step_count = 0;
    for seed in 0..60 {
        let mut numbers = Numbers(seed);
        let mut editor = opened_shop(seed % 2 == 0);
        editor.get();
        let first = editor.drawn();
        for number in 0..25 {
            let tables = editor.diagram().schema.tables;
            let table = tables.get(numbers.below(tables.len().max(1))).cloned();
            let column = table.as_ref().and_then(|table| {
                table
                    .columns
                    .get(numbers.below(table.columns.len().max(1)))
                    .cloned()
            });
            let column_type = json!({ "name": "int", "params": [], "array_dims": 0 });
            let new_table = json!({ "op": "table.add", "table": { "id": format!("table-{number}"), "name": format!("table_{number}") } });
            let operation = match (numbers.below(8), &table, &column) {
                (0, Some(table), _) => {
                    json!({ "op": "table.update", "id": table.id, "set": { "name": format!("name_{number}") } })
                }
                (1, Some(table), _) => json!({ "op": "table.delete", "id": table.id }),
                (2, Some(table), _) => {
                    json!({ "op": "column.add", "table_id": table.id, "column": { "id": format!("column-{number}"), "name": format!("column_{number}"), "type": column_type } })
                }
                (3, _, Some(column)) => json!({ "op": "column.delete", "id": column.id }),
                (4, _, Some(column)) => {
                    json!({ "op": "column.update", "id": column.id, "set": { "name": format!("name_{number}"), "unique": true } })
                }
                _ => new_table,
            };
            match numbers.below(4) {
                0 => {
                    let comment = format!("// typed {number} é😀\n");
                    let line_ends: Vec<usize> = editor
                        .text
                        .match_indices('\n')
                        .map(|(at, _)| at + 1)
                        .collect();
                    let at = line_ends
                        .get(numbers.below(line_ends.len().max(1)))
                        .copied()
                        .unwrap_or(0);
                    let from = editor.text[..at].encode_utf16().count();
                    editor.text.insert_str(at, &comment);
                    let payload = json!({ "changes": [{ "from": from, "to": from, "insert": comment }], "editor_revision": editor.text_revision });
                    editor.text_revision += 1;
                    // Some of them while a change waits.
                    if numbers.below(2) == 0 {
                        editor.start("dbml.edit", payload);
                        editor.start_change(json!([operation]));
                        let messages = editor.finish();
                        editor.take_edits(&messages);
                    } else {
                        editor.call("dbml.edit", payload);
                    }
                }
                1 if editor.undo_label().is_some() => {
                    editor.step("undo");
                    if numbers.below(2) == 0 {
                        editor.step("redo");
                    }
                }
                _ => {
                    editor.change(json!([operation]));
                }
            }
            editor.assert_text_is_the_diagram(&format!("seed {seed}, {number}"));
        }
        let last = editor.drawn();
        let mut steps = 0;
        while editor.undo_label().is_some() {
            editor.step("undo");
            editor.assert_text_is_the_diagram(&format!("seed {seed}, undone"));
            steps += 1;
        }
        assert_eq!(editor.drawn(), first, "seed {seed}");
        for _ in 0..steps {
            editor.step("redo");
            editor.assert_text_is_the_diagram(&format!("seed {seed}, redone"));
        }
        assert_eq!(editor.drawn(), last, "seed {seed}");
        step_count += steps;
    }
    assert!(step_count > 300, "only {step_count} steps");
}
