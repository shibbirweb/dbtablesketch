//! Every operation of the core, in rows that look random: after each the text says what the diagram
//! has, with the smallest edits only. An operation that is new to the core has to be made here too.

use std::collections::BTreeMap;

use serde_json::{Value, json};

use super::super::write_dbml_as;
use super::tests::{Sheet, comments_in, schema_maker, shop};
use super::{ReadText, differing_ids};
use crate::clipboard::{build_clipboard, clipboard_json_text};
use crate::dbml::round_trip_tests::SchemaMaker;
use crate::file_format::write_document;
use crate::model::{CodeRelationships, Diagram, Dialect, Id};
use crate::operations::OPERATION_TYPES;

/// What the shop does not have: a schema, an enum, a group of its own, notes, records, a project and
/// relationships in every form.
const MORE: &str = "
// The project
Project shop {
    database_type: 'PostgreSQL' // not read
    Note: 'Sells' // why
}

// Orders go through these
Enum store.states [note: 'All'] {
    open // new
    paid [note: 'In full'] // ok
    sent
}

Table store.stock as S { // what is there
    id int [pk]
    state store.states [default: 'open'] // now
    item_id int [ref: - items.id] // which
    (weird) text
    parent int
    records (id, state) { // some
        1, 'open' // one
        2, 'paid'
        3
    }
}

Ref chain [color: #ff0000] { // several
    // up
    S.parent > S.id // self
    // across
    S.id <> customers.id [note: 'x'] // many
}

TableGroup storage [color: #00ff00, note: 'g'] {
    S // stock
    items
}

// Remember
Note todo {
    'Count it' // soon
}
Note \"second one\" { 'b' }
";

/// A text with every kind of object, and comments everywhere.
pub(crate) fn whole_text() -> String {
    format!("{}{}", shop(), MORE.replace("    (weird) text\n", ""))
}

/// Makes operations that look random.
pub(crate) struct Operations {
    maker: SchemaMaker,
}

impl Operations {
    pub(crate) fn new(seed: u64) -> Self {
        Self {
            maker: schema_maker(seed),
        }
    }

    /// A random operation of any kind.
    #[cfg(feature = "dbml-import")]
    pub(crate) fn any(&mut self, diagram: &Diagram, number: usize) -> Option<Value> {
        let name = OPERATION_TYPES[self.maker.below(OPERATION_TYPES.len())];
        self.next(name, diagram, number)
    }

    fn one_of<'list, One>(&mut self, list: &'list [One]) -> Option<&'list One> {
        list.get(self.maker.below(list.len().max(1)))
    }

    fn maybe(&mut self, value: Value) -> Value {
        if self.maker.flag() {
            value
        } else {
            Value::Null
        }
    }

    fn text(&mut self) -> &'static str {
        ["", "it's", "two\nlines", "x ] y"][self.maker.below(4)]
    }

    /// A random one of the operation `name`; `None` when the diagram has nothing for it.
    fn next(&mut self, name: &str, diagram: &Diagram, number: usize) -> Option<Value> {
        let schema = &diagram.schema;
        let table = self.one_of(&schema.tables);
        let other_table = self.one_of(&schema.tables);
        let column = table.and_then(|table| self.one_of(&table.columns));
        let other_column = other_table.and_then(|table| self.one_of(&table.columns));
        let index = table.and_then(|table| self.one_of(&table.indexes));
        let relationship = self.one_of(&schema.relationships);
        let group = self.one_of(&schema.groups);
        let note = self.one_of(&schema.notes);
        let named_enum = self.one_of(&schema.enums);
        let namespace = self.one_of(&schema.schemas);
        let checks = schema.tables.iter().flat_map(|table| {
            let of_columns = table.columns.iter().flat_map(|column| &column.checks);
            of_columns.chain(&table.checks)
        });
        let checks: Vec<_> = checks.collect();
        let check = self.one_of(&checks).copied();
        let new_id = format!("new-{number}");
        let new_name = format!(
            "{}_{number}",
            ["made", "Made up", "select"][self.maker.below(3)]
        );
        let text = self.text();
        let color = self.maybe(json!("#123456"));
        let maybe_name = self.maybe(json!(new_name));
        let schema_id = self.maybe(json!(namespace.map(|one| &one.id)));
        let mut picked: Vec<Id> = schema.tables.iter().map(|one| one.id.clone()).collect();
        picked.extend(schema.notes.iter().map(|one| one.id.clone()));
        picked.retain(|_| self.maker.below(4) == 0);
        let members = schema.tables.iter().map(|one| one.id.clone());
        let members: Vec<Id> = members.filter(|_| self.maker.flag()).collect();
        let type_name = ["int", "text", "varchar(20)"][self.maker.below(3)];
        let mut column_type = json!({ "name": type_name, "params": [], "array_dims": 0 });
        if let Some(named_enum) = named_enum.filter(|_| self.maker.flag()) {
            column_type = json!({ "enum_id": named_enum.id, "array_dims": 0 });
        }
        let action =
            [json!(null), json!("cascade"), json!("set_null")][self.maker.below(3)].clone();
        let kind = ["many_to_one", "one_to_one", "many_to_many"][self.maker.below(3)];
        let fields = match name {
            "diagram.update" => json!({ "set": { "name": new_name, "description": text } }),
            "settings.update" => json!({ "set": { "comments_collapsed": self.maker.flag() } }),
            "dialect.change" => {
                json!({ "dialect": (["mysql", "postgresql", "sqlite", "sqlserver"][self.maker.below(4)]) })
            }
            "document.replace" => {
                let mut other = diagram.clone();
                other.dbml_text = None;
                other.schema.tables.retain(|_| self.maker.below(5) > 0);
                let known: Vec<&Id> = other.schema.tables.iter().map(|one| &one.id).collect();
                other.schema.relationships.retain(|one| {
                    known.contains(&&one.from.table_id) && known.contains(&&one.to.table_id)
                });
                other
                    .layout
                    .relationships
                    .retain(|id, _| other.schema.relationships.iter().any(|one| one.id == *id));
                other
                    .layout
                    .tables
                    .retain(|id, _| other.schema.tables.iter().any(|one| one.id == *id));
                json!({ "json": write_document(&other) })
            }
            "schema.add" => {
                json!({ "schema": { "id": new_id, "name": new_name, "comment": text } })
            }
            "schema.update" => json!({ "id": namespace?.id, "set": { "name": new_name } }),
            "schema.delete" => json!({ "id": namespace?.id }),
            "enum.add" => json!({ "enum": { "id": new_id, "schema_id": schema_id, "name": new_name,
                "values": [{ "name": "one", "comment": text }], "comment": "" } }),
            "enum.update" => {
                let mut values = json!(named_enum?.values);
                let list = values.as_array_mut()?;
                match self.maker.below(4) {
                    0 => list.push(json!({ "name": new_name, "comment": text })),
                    1 => list.reverse(),
                    2 if list.len() > 1 => drop(list.remove(0)),
                    _ => *list.last_mut()? = json!({ "name": new_name, "comment": "" }),
                }
                let set = [
                    json!({ "values": values }),
                    json!({ "name": new_name, "comment": text }),
                    json!({ "schema_id": schema_id }),
                ];
                json!({ "id": named_enum?.id, "set": set[self.maker.below(3)] })
            }
            "enum.delete" => json!({ "id": named_enum?.id }),
            "table.add" => {
                json!({ "table": { "id": new_id, "name": new_name, "schema_id": schema_id, "color": color,
                "group_id": group.map(|one| &one.id), "columns": [{ "id": format!("column-{number}"), "name": "id", "type": column_type }] } })
            }
            "table.update" => {
                let set = [
                    json!({ "name": new_name }),
                    json!({ "schema_id": schema_id }),
                    json!({ "alias": maybe_name }),
                    json!({ "color": color, "comment": text }),
                ];
                json!({ "id": table?.id, "set": set[self.maker.below(4)] })
            }
            "table.duplicate" => {
                let table = table?;
                let mut id_map = BTreeMap::new();
                let checks = table.columns.iter().flat_map(|column| &column.checks);
                let checks = checks.chain(&table.checks).map(|check| &check.id);
                let parts = table.columns.iter().map(|column| &column.id);
                let parts = parts.chain(table.indexes.iter().map(|index| &index.id));
                for (place, id) in parts.chain(checks).enumerate() {
                    id_map.insert(id.clone(), format!("copy-{number}-{place}"));
                }
                json!({ "id": table.id, "new_id": new_id, "id_map": id_map })
            }
            "table.delete" => json!({ "id": table?.id }),
            "column.add" => {
                json!({ "table_id": table?.id, "index": self.maker.below(table?.columns.len() + 1),
                "column": { "id": new_id, "name": new_name, "type": column_type, "comment": text } })
            }
            "column.update" => {
                let set = [
                    json!({ "name": new_name }),
                    json!({ "type": column_type }),
                    json!({ "nullable": self.maker.flag(), "unique": self.maker.flag() }),
                    json!({ "comment": text, "default": { "kind": "string", "value": "a'b" } }),
                    json!({ "primary_key": self.maker.flag() }),
                ];
                json!({ "id": column?.id, "set": set[self.maker.below(5)] })
            }
            "column.delete" => json!({ "id": column?.id }),
            "column.move" => {
                json!({ "id": column?.id, "index": self.maker.below(table?.columns.len()) })
            }
            "index.add" => {
                json!({ "table_id": table?.id, "index": { "id": new_id, "name": maybe_name,
                "kind": "unique", "method": null, "comment": text, "parts": [{ "column_id": column?.id, "order": "asc" }] } })
            }
            "index.update" => {
                json!({ "id": index?.id, "set": { "name": maybe_name, "comment": text } })
            }
            "index.delete" => json!({ "id": index?.id }),
            "index.move" => {
                json!({ "id": index?.id, "index": self.maker.below(table?.indexes.len()) })
            }
            "check.add" => {
                let parent = if self.maker.flag() {
                    &column?.id
                } else {
                    &table?.id
                };
                json!({ "parent_id": parent, "check": { "id": new_id, "name": maybe_name, "expression": "1 > 0" } })
            }
            "check.update" => {
                json!({ "id": check?.id, "set": { "expression": format!("{number} > 1") } })
            }
            "check.delete" => json!({ "id": check?.id }),
            "relationship.add" => {
                json!({ "relationship": { "id": new_id, "kind": kind, "name": maybe_name,
                "from": { "table_id": table?.id, "column_ids": [column?.id] },
                "to": { "table_id": other_table?.id, "column_ids": [other_column?.id] },
                "on_delete": action, "color": color } })
            }
            "relationship.update" => {
                let set = [
                    json!({ "kind": kind }),
                    json!({ "on_delete": action, "on_update": action }),
                    json!({ "name": maybe_name }),
                    json!({ "color": color, "comment": text }),
                ];
                json!({ "id": relationship?.id, "set": set[self.maker.below(4)] })
            }
            "relationship.swap" | "relationship.delete" => json!({ "id": relationship?.id }),
            "group.add" => {
                json!({ "group": { "id": new_id, "name": new_name, "color": color, "comment": text }, "member_ids": members })
            }
            "group.update" => {
                json!({ "id": group?.id, "set": { "name": new_name, "color": color, "comment": text } })
            }
            "group.delete" => {
                json!({ "id": group?.id, "members": (["keep_members", "delete_members"][self.maker.below(2)]) })
            }
            "group.set_members" => json!({ "id": group?.id, "member_ids": members }),
            "group.move" => {
                json!({ "id": group?.id, "index": self.maker.below(schema.groups.len()) })
            }
            "note.add" => json!({ "note": { "id": new_id, "name": maybe_name, "content": text } }),
            "note.update" => {
                json!({ "id": note?.id, "set": { "name": maybe_name, "content": text } })
            }
            "note.delete" => json!({ "id": note?.id }),
            "records.set" => {
                let columns: Vec<&Id> = table?.columns.iter().map(|one| &one.id).collect();
                let row: Vec<Value> = columns.iter().map(|_| json!(number)).collect();
                let rows: Vec<&Vec<Value>> = (0..self.maker.below(4)).map(|_| &row).collect();
                self.maybe(json!({ "table_id": table?.id, "records": { "columns": columns, "rows": rows } }))
            }
            "records.update_cells" => {
                let with_rows = schema.tables.iter();
                let mut with_rows = with_rows.filter(|table| {
                    table
                        .records
                        .as_ref()
                        .is_some_and(|records| !records.rows.is_empty())
                });
                let table = with_rows.next()?;
                let records = table.records.as_ref()?;
                json!({ "table_id": table.id, "cells": [{ "row": self.maker.below(records.rows.len()),
                    "column_id": self.one_of(&records.columns)?, "value": text }] })
            }
            "layout.move" => json!({ "moves": [{ "id": table?.id, "x": number, "y": 0 }] }),
            "layout.resize" => json!({ "id": table?.id, "width": 300 }),
            "layout.collapse" => json!({ "ids": [table?.id], "collapsed": self.maker.flag() }),
            "layout.bend" => json!({ "id": relationship?.id, "bend": null }),
            "layout.route" => json!({ "id": relationship?.id, "route": null }),
            "layout.flow" => json!({ "id": relationship?.id, "reversed": self.maker.flag() }),
            "layout.lock" => json!({ "ids": [table?.id], "locked": self.maker.flag() }),
            "objects.delete" => json!({ "ids": picked }),
            "objects.recolor" => json!({ "ids": picked, "color": color }),
            "objects.paste" => {
                let ids: Vec<Value> = picked.iter().map(|id| json!(id)).collect();
                let copied = build_clipboard(diagram, &ids, "test").ok()?;
                let schema = copied.schema.into_schema_section().ok()?;
                let json = clipboard_json_text(diagram.dialect, &schema, &copied.layout);
                json!({ "json": json, "position": { "x": 0, "y": 0 } })
            }
            other => panic!("the operation {other} is not made here"),
        };
        let mut operation = fields.as_object()?.clone();
        operation.insert("op".to_owned(), json!(name));
        Some(Value::Object(operation))
    }
}

/// Whether a text can say the diagram at all: two tables can have one name.
fn can_be_said(sheet: &Sheet) -> bool {
    let schema = sheet.schema();
    let mut count = 0;
    let read = ReadText::new(
        write_dbml_as(schema, sheet.diagram.settings.code_relationships),
        sheet.diagram.dialect,
        schema,
        &mut || {
            count += 1;
            format!("other-{count}")
        },
    );
    !read.has_errors() && differing_ids(&read.schema, schema).is_empty()
}

/// Runs `count` operations on a text and checks it after each; counts them by name.
fn check_rows(
    text: &str,
    code_relationships: CodeRelationships,
    seed: u64,
    count: usize,
    run_counts: &mut BTreeMap<String, usize>,
) {
    let mut sheet = Sheet::new(text, Dialect::Postgresql);
    sheet.diagram.settings.code_relationships = code_relationships;
    sheet.diagram.name = "shop".to_owned();
    let mut operations = Operations::new(seed);
    for number in 0..count {
        let name = OPERATION_TYPES[operations.maker.below(OPERATION_TYPES.len())];
        // Whole tables go rarely, or nothing is left to change.
        let is_large = matches!(
            name,
            "document.replace" | "objects.delete" | "table.delete" | "group.delete"
        );
        if is_large && operations.maker.below(4) > 0 {
            continue;
        }
        let Some(operation) = operations.next(name, &sheet.diagram, number) else {
            continue;
        };
        let (before, text_before) = (sheet.diagram.clone(), sheet.text.clone());
        if !sheet.run(std::slice::from_ref(&operation)) {
            continue;
        }
        if !can_be_said(&sheet) {
            sheet.diagram = before;
            continue;
        }
        *run_counts.entry(name.to_owned()).or_default() += 1;
        if name == "diagram.update" {
            sheet.project.name = Some(sheet.diagram.name.clone());
            sheet.project.note = Some(sheet.diagram.description.clone());
        }
        let followed = sheet.follow(&before.schema);
        sheet.project = Default::default();
        let context = || {
            format!(
                "seed {seed}: {operation}\n{text_before}\n=>\n{}",
                sheet.text
            )
        };
        let found = &followed.read.diagnostics;
        assert!(!followed.read.has_errors(), "{found:?}\n{}", context());
        let differing = differing_ids(&followed.read.schema, sheet.schema());
        assert!(differing.is_empty(), "{differing:?} {}", context());
        assert!(!followed.is_written_again, "{}", context());
        assert_eq!(followed.rewritten_objects, 0, "{}", context());
        if name.starts_with("layout.") || name == "settings.update" {
            assert_eq!(sheet.text, text_before, "{}", context());
        }
        let keeps_comments = ["update", "add", "recolor", "paste", "move"]
            .iter()
            .any(|end| name.ends_with(end));
        // A comment goes with what it stands on: a setting, a note, a table's line in its old group.
        let takes_comments = [
            "column.update",
            "diagram.update",
            "enum.update",
            "group.add",
            "relationship.update",
        ];
        if keeps_comments && !takes_comments.contains(&name) {
            let (left, had) = (comments_in(&sheet.text), comments_in(&text_before));
            assert!(left >= had, "{}", context());
        }
    }
}

/// `DBML_EDIT_ROWS=2000` tries that many rows, for a longer search after a change.
///
/// Runs every operation on the text as `variant` makes it. One test for each, so they run beside
/// each other.
fn check_every_operation(code_relationships: CodeRelationships, variant: fn(&str) -> String) {
    let text = variant(&whole_text());
    let mut run_counts = BTreeMap::new();
    let seed_count: Option<u64> = std::env::var("DBML_EDIT_ROWS")
        .ok()
        .and_then(|count| count.parse().ok());
    for seed in 0..seed_count.unwrap_or(60) {
        check_rows(&text, code_relationships, seed, 60, &mut run_counts);
    }
    for name in OPERATION_TYPES {
        let count = run_counts.get(name).copied().unwrap_or_default();
        assert!(count >= 3, "{name} ran {count} times: {run_counts:?}");
    }
}

// AC: CM-04.1
#[test]
fn every_operation_leaves_a_text_that_says_the_diagram() {
    check_every_operation(CodeRelationships::Separate, str::to_owned);
}

// AC: CM-13.2
#[test]
fn every_operation_follows_with_relationships_in_columns() {
    check_every_operation(CodeRelationships::InColumn, str::to_owned);
}

// AC: CM-04.1, CM-04.3
#[test]
fn every_operation_follows_a_text_with_tabs() {
    check_every_operation(CodeRelationships::Separate, |text| {
        text.replace("    ", "\t")
    });
}

// AC: CM-04.1
#[test]
fn every_operation_follows_a_text_with_the_line_ends_of_windows() {
    check_every_operation(CodeRelationships::Separate, |text| {
        text.replace('\n', "\r\n")
    });
}
