//! Relationships, enums, records and the project change only their own lines of the text (CM-04).

use serde_json::{Value, json};

use super::tests::{Sheet, expect_in_shop, shop};
use crate::dbml::ProjectDetails;
use crate::model::{Dialect, SchemaSection};

const LINKS: &str = "\
Table a {
  id int [pk]
  b_id int [not null, ref: > b.id] // to b
  c_id int
  d_id int
}
Table b as B {
  id int [pk]
  other int
  a_id int [ref: < a.d_id] // turned
}

// one line
Ref: a.c_id > B.id // its comment

// named
Ref both [update: cascade] {
  // the first
  b.id - a.id [ delete: cascade ] // 1
  // the second
  a.c_id > a.id // 2
}
";

fn relationship_between(sheet: &Sheet, first: (&str, &str), second: (&str, &str)) -> String {
    let ends = [
        sheet.column(first.0, first.1),
        sheet.column(second.0, second.1),
    ];
    let mut relationships = sheet.schema().relationships.iter();
    let found = relationships.find(|one| {
        let columns = [&one.from.column_ids[0], &one.to.column_ids[0]];
        columns == [&ends[0], &ends[1]] || columns == [&ends[1], &ends[0]]
    });
    found.expect("the relationship").id.clone()
}

fn link_sheet() -> Sheet {
    Sheet::new(LINKS, Dialect::Postgresql)
}

/// Changes one relationship of `LINKS` and expects these replacements.
fn expect_link(
    first: (&str, &str),
    second: (&str, &str),
    set: Value,
    replacements: &[(&str, &str)],
) {
    let mut sheet = link_sheet();
    let id = relationship_between(&sheet, first, second);
    let operation = if set.is_null() {
        json!({ "op": "relationship.swap", "id": id })
    } else {
        json!({ "op": "relationship.update", "id": id, "set": set })
    };
    sheet.expect(operation, replacements);
}

/// Changes the diagram itself and expects the text with these replacements.
fn expect_change(
    sheet: &mut Sheet,
    change: impl FnOnce(&mut SchemaSection),
    replacements: &[(&str, &str)],
) {
    let before = sheet.schema().clone();
    let mut expected = sheet.text.clone();
    for (old, new) in replacements {
        assert_eq!(expected.matches(old).count(), 1, "{old:?} in\n{expected}");
        expected = expected.replace(old, new);
    }
    change(&mut sheet.diagram.schema);
    let followed = sheet.follow(&before);
    assert_eq!(sheet.text, expected);
    assert_eq!(followed.rewritten_objects, 0);
    assert!(!followed.is_written_again && !followed.read.has_errors());
}

// AC: CM-04.1, CM-12.3
#[test]
fn a_relationship_on_a_line_changes_where_it_stands() {
    let (from, to) = (("a", "c_id"), ("b", "id"));
    let cases: [(Value, (&str, &str)); 6] = [
        (
            json!({ "kind": "one_to_one" }),
            ("a.c_id > B.id", "a.c_id - B.id"),
        ),
        (
            json!({ "on_delete": "set_null", "on_update": "no_action" }),
            ("B.id //", "B.id [delete: set null, update: no action] //"),
        ),
        (
            json!({ "color": "#ff0000" }),
            ("B.id //", "B.id [color: #ff0000] //"),
        ),
        (
            json!({ "comment": "it's" }),
            ("B.id //", "B.id [note: 'it\\'s'] //"),
        ),
        (
            json!({ "name": "to b" }),
            ("Ref: a.c_id", "Ref \"to b\": a.c_id"),
        ),
        // Swapped, only the sign turns.
        (Value::Null, ("a.c_id > B.id", "a.c_id < B.id")),
    ];
    for (set, replacement) in cases {
        expect_link(from, to, set, &[replacement]);
    }
}

// AC: CM-04.1
#[test]
fn a_relationship_in_a_block_changes_where_it_stands() {
    let first = (("a", "id"), ("b", "id"));
    let second = (("a", "c_id"), ("a", "id"));
    expect_link(
        first.0,
        first.1,
        json!({ "on_delete": null }),
        &[(" [ delete: cascade ] // 1", " // 1")],
    );
    expect_link(
        first.0,
        first.1,
        json!({ "on_delete": "restrict", "name": "other", "comment": "x" }),
        &[
            ("[ delete: cascade ]", "[ delete: restrict, note: 'x' ]"),
            ("Ref both", "Ref other"),
        ],
    );
    expect_link(
        first.0,
        first.1,
        json!({ "name": null }),
        &[("Ref both [", "Ref [")],
    );
    expect_link(
        second.0,
        second.1,
        json!({ "on_update": "restrict" }),
        &[("a.id // 2", "a.id [update: restrict] // 2")],
    );
    // What only the whole block can say moves the line to a `Ref` of its own.
    expect_link(
        second.0,
        second.1,
        json!({ "on_update": null }),
        &[(
            "  // the second\n  a.c_id > a.id // 2\n}\n",
            "}\nRef: a.c_id > a.id\n",
        )],
    );
    expect_link(
        second.0,
        second.1,
        json!({ "name": "second" }),
        &[(
            "  // the second\n  a.c_id > a.id // 2\n}\n",
            "}\nRef second: a.c_id > a.id [update: cascade]\n",
        )],
    );
}

// AC: CM-04.1
#[test]
fn a_relationship_on_a_column_stays_there_while_a_setting_can_say_it() {
    let on_column = (("a", "b_id"), ("b", "id"));
    let turned = (("a", "d_id"), ("b", "a_id"));
    expect_link(
        on_column.0,
        on_column.1,
        json!({ "kind": "one_to_one" }),
        &[("ref: > b.id", "ref: - b.id")],
    );
    expect_link(
        on_column.0,
        on_column.1,
        Value::Null,
        &[("ref: > b.id", "ref: < b.id")],
    );
    expect_link(
        turned.0,
        turned.1,
        Value::Null,
        &[("ref: < a.d_id", "ref: > a.d_id")],
    );
    // One to one starts at the other table, which this column cannot say.
    expect_link(
        turned.0,
        turned.1,
        json!({ "kind": "one_to_one" }),
        &[
            (" [ref: < a.d_id]", ""),
            ("// 2\n}\n", "// 2\n}\nRef: a.d_id - b.a_id\n"),
        ],
    );
    expect_link(
        on_column.0,
        on_column.1,
        json!({ "on_delete": "cascade" }),
        &[
            (", ref: > b.id", ""),
            (
                "// 2\n}\n",
                "// 2\n}\nRef: a.b_id > b.id [delete: cascade]\n",
            ),
        ],
    );
}

// AC: CM-04.1
#[test]
fn optional_sides_and_ends_change_alone() {
    let mut sheet = link_sheet();
    let line = relationship_between(&sheet, ("a", "c_id"), ("b", "id"));
    let other = sheet.column("b", "other");
    let change = |id: &str, change: &dyn Fn(&mut crate::model::Relationship)| {
        let id = id.to_owned();
        let mut relationships = sheet.schema().relationships.clone();
        let mut found = relationships.iter_mut();
        change(found.find(|one| one.id == id).expect("it"));
        relationships
    };
    let optional = change(&line, &|one| one.from_optional = true);
    expect_change(
        &mut sheet,
        |schema| schema.relationships = optional,
        &[("a.c_id > B.id", "a.c_id ?> B.id")],
    );
    // Another column of the same table: its alias stays.
    expect_change(
        &mut sheet,
        |schema| {
            let mut found = schema.relationships.iter_mut();
            let one = found.find(|one| one.id == line).expect("it");
            one.to.column_ids = vec![other];
        },
        &[("B.id // its", "B.other // its")],
    );
    let table = sheet.table("a");
    let column = sheet.column("a", "d_id");
    expect_change(
        &mut sheet,
        |schema| {
            let mut found = schema.relationships.iter_mut();
            let one = found.find(|one| one.id == line).expect("it");
            one.to.table_id = table;
            one.to.column_ids = vec![column];
        },
        &[("B.other // its", "a.d_id // its")],
    );
}

// AC: CM-04.1, CM-04.3
#[test]
fn a_new_relationship_goes_behind_the_last_one() {
    expect_in_shop(
        |sheet| {
            let end = |table: &str, column: &str| json!({ "table_id": sheet.table(table), "column_ids": [sheet.column(table, column)] });
            json!({ "op": "relationship.add", "relationship": {
                "id": "new", "kind": "many_to_one", "from": end("items", "id"), "to": end("customers", "id"),
            } })
        },
        &[(
            "// with its items\n",
            "// with its items\nRef: items.id > customers.id\n",
        )],
    );
}

const STATES: &str = "\
// What an order goes through
Enum states [note: 'All'] {
    open // new ones
    // money came
    paid [note: 'In full'] // ok

    \"sent out\"
}
Table orders {
    state states [default: 'open'] // now
}
";

fn update_enum(sheet: &Sheet, set: Value) -> Value {
    json!({ "op": "enum.update", "id": sheet.schema().enums[0].id, "set": set })
}

fn expect_states(names: &[(&str, &str)], replacements: &[(&str, &str)]) {
    let values = names.iter();
    let values: Vec<Value> = values
        .map(|(name, comment)| json!({ "name": name, "comment": comment }))
        .collect();
    let mut sheet = Sheet::new(STATES, Dialect::Postgresql);
    let operation = update_enum(&sheet, json!({ "values": values }));
    sheet.expect(operation, replacements);
}

// AC: CM-04.1, CM-04.2, CM-04.3
#[test]
fn enum_values_are_edited_line_by_line() {
    let (open, paid, sent) = (("open", ""), ("paid", "In full"), ("sent out", ""));
    expect_states(
        &[open, paid, sent, ("back", "Not wanted")],
        &[(
            "    \"sent out\"\n",
            "    \"sent out\"\n    back [note: 'Not wanted']\n",
        )],
    );
    expect_states(
        &[open, sent],
        &[("    // money came\n    paid [note: 'In full'] // ok\n", "")],
    );
    expect_states(
        &[open, ("paid", ""), sent],
        &[("paid [note: 'In full']", "paid")],
    );
    expect_states(
        &[("open", "x"), ("paid", "y"), sent],
        &[("open //", "open [note: 'x'] //"), ("'In full'", "'y'")],
    );
    expect_states(
        &[open, ("money in", "In full"), sent],
        &[("    paid [", "    \"money in\" [")],
    );
    expect_states(
        &[paid, open, sent],
        &[
            ("    open // new ones\n", ""),
            ("] // ok\n", "] // ok\n    open // new ones\n"),
        ],
    );
    let mut sheet = Sheet::new(STATES, Dialect::Postgresql);
    let operation = update_enum(&sheet, json!({ "comment": "" }));
    sheet.expect(operation, &[(" [note: 'All']", "")]);
    let operation = json!({ "op": "enum.add", "enum": {
        "id": "new", "schema_id": null, "name": "kinds", "values": [{ "name": "a", "comment": "" }], "comment": "",
    } });
    sheet.expect(
        operation,
        &[(
            "    \"sent out\"\n}\n",
            "    \"sent out\"\n}\n\nEnum kinds {\n    a\n}\n",
        )],
    );
}

const ROWS: &str = "\
Table a {
  id int
  name text

  records {
    1, 'x' // first
    // the second
    2,   'y'
    3
  }
}
";

// AC: CM-04.1
#[test]
fn records_are_edited_value_by_value() {
    let columns = |sheet: &Sheet| [sheet.column("a", "id"), sheet.column("a", "name")];
    let update = |row: usize, column: usize, value: Value| {
        move |sheet: &Sheet| {
            json!({ "op": "records.update_cells", "table_id": sheet.table("a"), "cells": [
            { "row": row, "column_id": columns(sheet)[column], "value": value },
        ] })
        }
    };
    let expect = |operation: &dyn Fn(&Sheet) -> Value, replacement: (&str, &str)| {
        let mut sheet = Sheet::new(ROWS, Dialect::Postgresql);
        let operation = operation(&sheet);
        sheet.expect(operation, &[replacement]);
    };
    expect(&update(1, 1, json!("it's")), ("'y'", "'it\\'s'"));
    expect(&update(0, 0, json!(null)), ("1, 'x' //", "null, 'x' //"));
    // The value that is left out gets its place.
    expect(&update(2, 1, json!("z")), ("    3\n", "    3, 'z'\n"));
    let set = |rows: Value| {
        move |sheet: &Sheet| {
            json!({ "op": "records.set", "table_id": sheet.table("a"),
            "records": { "columns": columns(sheet), "rows": rows } })
        }
    };
    let (first, second, third) = (json!([1, "x"]), json!([2, "y"]), json!([3, null]));
    expect(
        &set(json!([first, second, third, [4, "n"]])),
        ("    3\n", "    3\n    4, 'n'\n"),
    );
    expect(
        &set(json!([first, third])),
        ("    // the second\n    2,   'y'\n", ""),
    );
    expect(
        &set(json!([[0, true], first, second, third])),
        ("    1, 'x' //", "    0, true\n    1, 'x' //"),
    );
}

// AC: CM-04.1
#[test]
fn the_project_follows_the_diagrams_name_and_description() {
    let text = "// top\nProject \"shop\" { // p\n  database_type: 'MySQL' // d\n}\nTable a {\n  id int\n}\n";
    let mut sheet = Sheet::new(text, Dialect::Mysql);
    let mut expect = |name: Option<&str>, note: Option<&str>, replacements: &[(&str, &str)]| {
        sheet.project = ProjectDetails {
            name: name.map(str::to_owned),
            note: note.map(str::to_owned),
            database_type: None,
        };
        expect_change(&mut sheet, |_| {}, replacements);
    };
    expect(Some("my store"), None, &[("\"shop\"", "\"my store\"")]);
    expect(
        None,
        Some("Sells"),
        &[("// d\n", "// d\n  Note: 'Sells'\n")],
    );
    expect(
        Some("store"),
        Some("Sells more"),
        &[("\"my store\"", "store"), ("'Sells'", "'Sells more'")],
    );
    expect(None, Some(""), &[("  Note: 'Sells more'\n", "")]);
    expect(Some("store"), Some(""), &[]);

    let mut sheet = Sheet::new("Project {\n}\n", Dialect::Mysql);
    sheet.project.name = Some("x".to_owned());
    sheet.project.note = Some("a\nb".to_owned());
    expect_change(&mut sheet, |_| {}, &[("{\n}", "{\n  Note: '''a\nb'''\n}")]);
    // A text without a project says nothing of them.
    let mut sheet = Sheet::new(&shop(), Dialect::Mysql);
    sheet.project.name = Some("x".to_owned());
    expect_change(&mut sheet, |_| {}, &[]);
}
