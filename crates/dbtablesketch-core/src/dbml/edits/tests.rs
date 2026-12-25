//! Each command changes only its own lines of the text (CM-04). The commands are the core's own
//! operations, and after each the text is read again and has to say what the diagram has.

use serde_json::{Value, json};

use super::super::mapping::ProjectDetails;
use super::super::mapping_tests::valid_fixtures;
use super::super::round_trip_tests::SchemaMaker;
use super::super::write_dbml;
use super::text_changes::replaced;
use super::{FollowedText, ReadText, differing_ids, follow_schema};
use crate::editing::run_operations;
use crate::model::{CodeRelationships, Diagram, Dialect, SchemaSection};

/// Comments, blank lines and uneven spacing everywhere.
const SHOP: &str = "\
// The shop: do not touch this line

/* People */
Table customers as C [headercolor: #3498DB]   {   // who buys
    id    int   [pk, increment]  // the key

    // How to reach them
    email varchar( 80 ) [ not null , unique ]   // lower case
    name  text
    /* old */ level int [default: 1, note: 'From 1 to 5'] // stars

    Indexes {
        // for the search
        (name, email) [name: \"by_name\"]  // both
        email [unique]
    }
}


// Paid and open ones
Table \"orders\" {
    id int [pk]
    customer_id   int  [ref: > C.id]  // the buyer
    total decimal(10,2) [
      not null, // always known
      default: 0,
      check: `total >= 0` // no refunds
    ]

    checks {
        `total < 1000000` [name: 'limit'] // by law
    }
    // the end of orders
}

Table items { id int [pk], order_id int }

// Links
Ref item_order: items.order_id > orders.id [delete: cascade] // with its items

TableGroup sales { // together
    C  // first
    orders
}
";

pub(super) fn shop() -> String {
    // A line of its own for each column, since a comma is no DBML there.
    SHOP.replace(
        "{ id int [pk], order_id int }",
        "{\n    id int [pk]\n    order_id int }",
    )
}

/// A diagram beside its text.
pub(super) struct Sheet {
    pub(super) diagram: Diagram,
    pub(super) text: String,
    id_count: usize,
    rewritten_objects: usize,
    /// What the next change is of the diagram's name and description.
    pub(super) project: ProjectDetails,
}

impl Sheet {
    pub(super) fn new(text: &str, dialect: Dialect) -> Self {
        let mut diagram: Diagram = serde_json::from_str(include_str!(
            "../../../../../packages/file-format/fixtures/valid/empty.dbts.json"
        ))
        .expect("a diagram");
        diagram.dialect = dialect;
        let mut id_count = 0;
        let read = ReadText::new(text.to_owned(), dialect, &diagram.schema, &mut || {
            id_count += 1;
            format!("id-{id_count}")
        });
        assert!(!read.has_errors(), "{:?}\n{text}", read.diagnostics);
        diagram.schema = read.schema;
        Self {
            diagram,
            text: text.to_owned(),
            id_count,
            rewritten_objects: 0,
            project: ProjectDetails::default(),
        }
    }

    pub(super) fn schema(&self) -> &SchemaSection {
        &self.diagram.schema
    }

    pub(super) fn table(&self, name: &str) -> String {
        let tables = &mut self.schema().tables.iter();
        tables
            .find(|table| table.name == name)
            .expect(name)
            .id
            .clone()
    }

    pub(super) fn column(&self, table: &str, name: &str) -> String {
        let table = self.schema().tables.iter().find(|one| one.name == table);
        let mut columns = table.expect("the table").columns.iter();
        columns
            .find(|column| column.name == name)
            .expect(name)
            .id
            .clone()
    }

    pub(super) fn index(&self, table: &str, place: usize) -> String {
        let table = self.schema().tables.iter().find(|one| one.name == table);
        table.expect("the table").indexes[place].id.clone()
    }

    /// Runs operations on the diagram; false when they are refused.
    pub(super) fn run(&mut self, operations: &[Value]) -> bool {
        let id_count = &mut self.id_count;
        let mut make_id = || {
            *id_count += 1;
            format!("id-{id_count}")
        };
        run_operations(&mut self.diagram, operations, &mut make_id, &[]).is_ok()
    }

    /// Lets the text follow a change of the diagram from `before`.
    pub(super) fn follow(&mut self, before: &SchemaSection) -> FollowedText {
        let dialect = self.diagram.dialect;
        let id_count = &mut self.id_count;
        let mut make_id = || {
            *id_count += 1;
            format!("id-{id_count}")
        };
        let read = ReadText::new(self.text.clone(), dialect, before, &mut make_id);
        let followed = follow_schema(
            read,
            &self.diagram.schema,
            &self.project,
            dialect,
            self.diagram.settings.code_relationships,
            &mut make_id,
        )
        .expect("a text that can be edited");
        let mut text = self.text.clone();
        for edits in &followed.edits {
            text = replaced(&text, 0..text.len(), edits);
        }
        assert_eq!(text, followed.read.text);
        self.rewritten_objects += followed.rewritten_objects;
        self.text = text;
        followed
    }

    /// Runs one command and expects the text with these replacements, each of a text that stands
    /// once in it.
    pub(super) fn expect(&mut self, operation: Value, replacements: &[(&str, &str)]) {
        let before = self.schema().clone();
        let mut expected = self.text.clone();
        for (old, new) in replacements {
            assert_eq!(expected.matches(old).count(), 1, "{old:?} in\n{expected}");
            expected = expected.replace(old, new);
        }
        assert!(self.run(std::slice::from_ref(&operation)), "{operation}");
        let followed = self.follow(&before);
        assert_eq!(self.text, expected, "{operation}");
        assert!(!followed.is_written_again, "{operation}");
        assert_eq!(followed.rewritten_objects, 0, "{operation}");
        assert!(!followed.read.has_errors(), "{operation}");
        assert!(differing_ids(&followed.read.schema, self.schema()).is_empty());
        // Saying the same again changes nothing.
        let same = self.schema().clone();
        assert!(self.follow(&same).edits.is_empty(), "{operation}");
    }
}

/// Runs one command on the shop and expects these replacements.
pub(super) fn expect_in_shop(operation: impl Fn(&Sheet) -> Value, replacements: &[(&str, &str)]) {
    // The same with tabs, and with the line ends of Windows.
    let plain = shop();
    let variants: [fn(&str) -> String; 3] = [
        str::to_owned,
        |text| text.replace("    ", "\t"),
        |text| text.replace('\n', "\r\n"),
    ];
    for variant in variants {
        let mut sheet = Sheet::new(&variant(&plain), Dialect::Postgresql);
        let operation = operation(&sheet);
        let replacements: Vec<(String, String)> = replacements
            .iter()
            .map(|(old, new)| (variant(old), variant(new)))
            .collect();
        let replacements: Vec<(&str, &str)> = replacements
            .iter()
            .map(|(old, new)| (old.as_str(), new.as_str()))
            .collect();
        sheet.expect(operation, &replacements);
    }
}

fn update_column(sheet: &Sheet, table: &str, column: &str, set: Value) -> Value {
    json!({ "op": "column.update", "id": sheet.column(table, column), "set": set })
}

// AC: CM-04.1
#[test]
fn renaming_a_table_follows_every_place_that_names_it() {
    expect_in_shop(
        |sheet| json!({ "op": "table.update", "id": sheet.table("orders"), "set": { "name": "sales orders" } }),
        &[
            ("Table \"orders\"", "Table \"sales orders\""),
            ("> orders.id", "> \"sales orders\".id"),
            ("    orders\n}", "    \"sales orders\"\n}"),
        ],
    );
    // An alias stays one.
    expect_in_shop(
        |sheet| json!({ "op": "table.update", "id": sheet.table("customers"), "set": { "name": "clients" } }),
        &[("Table customers as C", "Table clients as C")],
    );
    expect_in_shop(
        |sheet| json!({ "op": "table.update", "id": sheet.table("customers"), "set": { "alias": "people" } }),
        &[
            ("customers as C ", "customers as people "),
            ("> C.id", "> people.id"),
            ("    C  // first", "    people  // first"),
        ],
    );
    expect_in_shop(
        |sheet| json!({ "op": "table.update", "id": sheet.table("customers"), "set": { "alias": null } }),
        &[
            ("customers as C ", "customers "),
            ("> C.id", "> customers.id"),
            ("    C  // first", "    customers  // first"),
        ],
    );
}

// AC: CM-04.1
#[test]
fn a_tables_color_and_note_are_edited_where_they_stand() {
    let update = |name: &'static str, set: Value| move |sheet: &Sheet| json!({ "op": "table.update", "id": sheet.table(name), "set": set });
    expect_in_shop(
        update("customers", json!({ "color": "#ff0000" })),
        &[("#3498DB", "#ff0000")],
    );
    expect_in_shop(
        update("customers", json!({ "color": null })),
        &[(" [headercolor: #3498DB]", "")],
    );
    expect_in_shop(
        update("orders", json!({ "color": "#ff0000" })),
        &[(
            "Table \"orders\" {",
            "Table \"orders\" [headercolor: #ff0000] {",
        )],
    );
    expect_in_shop(
        update("orders", json!({ "comment": "Paid and open" })),
        &[(
            "'limit'] // by law\n    }\n",
            "'limit'] // by law\n    }\n\n    Note: 'Paid and open'\n",
        )],
    );
    expect_in_shop(
        update("items", json!({ "comment": "Parts" })),
        &[(
            "    order_id int }",
            "    order_id int \n\n    Note: 'Parts'\n}",
        )],
    );
    let mut sheet = Sheet::new(
        "Table a [note: 'x', headercolor: #fff] {\n  id int\n}\nTable b {\n  id int\n  Note { \"old\" } // n\n}\n",
        Dialect::Postgresql,
    );
    let note = |sheet: &Sheet, name: &str, comment: &str| json!({ "op": "table.update", "id": sheet.table(name), "set": { "comment": comment } });
    let operation = note(&sheet, "a", "it's");
    sheet.expect(operation, &[("'x'", "'it\\'s'")]);
    let operation = note(&sheet, "a", "");
    sheet.expect(operation, &[("note: 'it\\'s', ", "")]);
    let operation = note(&sheet, "b", "new");
    sheet.expect(operation, &[("\"old\"", "'new'")]);
    let operation = note(&sheet, "b", "");
    sheet.expect(operation, &[("  Note { 'new' } // n\n", "")]);
}

// AC: CM-04.1, CM-04.3
#[test]
fn a_new_table_goes_behind_the_last_one_or_to_the_end() {
    let table = json!({ "op": "table.add", "table": {
        "id": "new-table", "name": "notes", "color": "#111111",
        "columns": [{ "id": "new-column", "name": "id", "type": { "name": "int", "params": [], "array_dims": 0 }, "nullable": false }],
    } });
    expect_in_shop(
        |_| table.clone(),
        &[(
            "    order_id int }\n",
            "    order_id int }\n\nTable notes [headercolor: #111111] {\n    id int [not null]\n}\n",
        )],
    );
    let written = "Table notes [headercolor: #111111] {\n  id int [not null]\n}";
    for (text, expected) in [
        ("", format!("{written}\n")),
        ("// only this", format!("// only this\n\n{written}")),
        (
            "Enum e {\n  a\n}\n",
            format!("Enum e {{\n  a\n}}\n\n{written}\n"),
        ),
        (
            "Enum e {\n  a\n}\n\n",
            format!("Enum e {{\n  a\n}}\n\n{written}\n"),
        ),
    ] {
        let mut sheet = Sheet::new(text, Dialect::Postgresql);
        let before = sheet.schema().clone();
        assert!(sheet.run(std::slice::from_ref(&table)));
        sheet.follow(&before);
        assert_eq!(sheet.text, expected);
    }
}

// AC: CM-04.1, CM-04.2
#[test]
fn deleting_a_table_takes_its_lines_its_comments_and_its_links() {
    expect_in_shop(
        |sheet| json!({ "op": "table.delete", "id": sheet.table("orders") }),
        &[
            (
                &shop()[shop().find("// Paid and open").expect("it")
                    ..shop().find("Table items").expect("it") - 1],
                "",
            ),
            (
                "// Links\nRef item_order: items.order_id > orders.id [delete: cascade] // with its items\n",
                "",
            ),
            ("    orders\n}", "}"),
        ],
    );
}

// AC: CM-04.1
#[test]
fn renaming_a_column_follows_every_place_that_names_it() {
    expect_in_shop(
        |sheet| update_column(sheet, "customers", "id", json!({ "name": "key" })),
        &[
            ("    id    int   [pk, i", "    key    int   [pk, i"),
            ("C.id", "C.key"),
        ],
    );
    expect_in_shop(
        |sheet| update_column(sheet, "customers", "email", json!({ "name": "e-mail" })),
        &[
            ("    email varchar", "    \"e-mail\" varchar"),
            ("(name, email)", "(name, \"e-mail\")"),
            ("        email [unique]", "        \"e-mail\" [unique]"),
        ],
    );
    // The checks of its table name it too.
    expect_in_shop(
        |sheet| update_column(sheet, "orders", "total", json!({ "name": "amount" })),
        &[
            ("    total decimal", "    amount decimal"),
            ("`total >= 0`", "`amount >= 0`"),
            ("`total < 1000000`", "`amount < 1000000`"),
        ],
    );
}

// AC: CM-04.1
#[test]
fn a_columns_type_and_flags_change_alone() {
    let cases: [(&str, &str, Value, (&str, &str)); 14] = [
        (
            "customers",
            "email",
            json!({ "type": { "name": "text", "params": [], "array_dims": 0 } }),
            ("varchar( 80 )", "text"),
        ),
        (
            "customers",
            "name",
            json!({ "type": { "name": "character varying", "params": [20], "array_dims": 1 } }),
            ("name  text", "name  \"character varying(20)[]\""),
        ),
        (
            "customers",
            "id",
            json!({ "primary_key": false }),
            ("[pk, increment]", "[increment, not null]"),
        ),
        (
            "customers",
            "id",
            json!({ "auto_increment": false }),
            ("[pk, increment]", "[pk]"),
        ),
        (
            "customers",
            "email",
            json!({ "nullable": true }),
            ("[ not null , unique ]", "[ unique ]"),
        ),
        (
            "customers",
            "email",
            json!({ "unique": false }),
            ("[ not null , unique ]", "[ not null ]"),
        ),
        (
            "customers",
            "name",
            json!({ "nullable": false }),
            ("name  text", "name  text [not null]"),
        ),
        (
            "customers",
            "name",
            json!({ "unique": true }),
            ("name  text", "name  text [unique]"),
        ),
        (
            "customers",
            "level",
            json!({ "nullable": false }),
            ("'From 1 to 5']", "'From 1 to 5', not null]"),
        ),
        (
            "orders",
            "total",
            json!({ "nullable": true }),
            ("      not null, // always known\n", ""),
        ),
        (
            "orders",
            "total",
            json!({ "default": null }),
            ("      default: 0,\n", ""),
        ),
        (
            "orders",
            "total",
            json!({ "default": { "kind": "expression", "value": "now()" } }),
            ("default: 0", "default: `now()`"),
        ),
        (
            "orders",
            "total",
            json!({ "checks": [] }),
            (
                "default: 0,\n      check: `total >= 0` // no refunds\n",
                "default: 0\n",
            ),
        ),
        (
            "customers",
            "level",
            json!({ "default": null }),
            ("[default: 1, note", "[note"),
        ),
    ];
    for (table, column, set, replacement) in cases {
        expect_in_shop(
            |sheet| update_column(sheet, table, column, set.clone()),
            &[replacement],
        );
    }
}

// AC: CM-04.1
#[test]
fn the_last_setting_takes_its_brackets_along() {
    let mut sheet = Sheet::new("Table a {\n  id int [unique] // x\n}\n", Dialect::Mysql);
    let operation = update_column(&sheet, "a", "id", json!({ "unique": false }));
    sheet.expect(operation, &[(" [unique]", "")]);
    let operation = update_column(&sheet, "a", "id", json!({ "comment": "two\nlines" }));
    sheet.expect(operation, &[("int //", "int [note: '''two\nlines'''] //")]);
    let operation = update_column(&sheet, "a", "id", json!({ "comment": "" }));
    sheet.expect(operation, &[(" [note: '''two\nlines''']", "")]);
}

// AC: CM-04.1, CM-04.3
#[test]
fn a_new_column_has_the_indentation_of_the_others() {
    let add = |sheet: &Sheet, table: &str, index: Value| {
        let mut operation = json!({ "op": "column.add", "table_id": sheet.table(table), "column": {
            "id": "new-column", "name": "extra", "type": { "name": "int", "params": [], "array_dims": 0 }, "nullable": true,
        } });
        if !index.is_null() {
            operation["index"] = index;
        }
        operation
    };
    expect_in_shop(
        |sheet| add(sheet, "customers", Value::Null),
        &[("// stars\n", "// stars\n    extra int [null]\n")],
    );
    expect_in_shop(
        |sheet| add(sheet, "customers", json!(1)),
        &[("// the key\n", "// the key\n    extra int [null]\n")],
    );
    expect_in_shop(
        |sheet| add(sheet, "customers", json!(0)),
        &[("    id    int", "    extra int [null]\n    id    int")],
    );
    expect_in_shop(
        |sheet| add(sheet, "items", Value::Null),
        &[(
            "    order_id int }",
            "    order_id int \n    extra int [null]\n}",
        )],
    );
    for (text, expected) in [
        ("Table a {\n}\n", "Table a {\n  extra int [null]\n}\n"),
        (
            "Table a { // c\n\n}\n",
            "Table a { // c\n  extra int [null]\n\n}\n",
        ),
        ("Table a {}", "Table a {\n  extra int [null]\n}"),
        (
            "Table a { id int }",
            "Table a { id int \n  extra int [null]\n}",
        ),
    ] {
        let mut sheet = Sheet::new(text, Dialect::Postgresql);
        let before = sheet.schema().clone();
        let operation = add(&sheet, "a", Value::Null);
        assert!(sheet.run(&[operation]));
        assert_eq!(sheet.follow(&before).rewritten_objects, 0);
        assert_eq!(sheet.text, expected);
    }
}

// AC: CM-04.1, CM-04.2
#[test]
fn deleting_a_column_takes_its_line_and_what_names_it() {
    expect_in_shop(
        |sheet| json!({ "op": "column.delete", "id": sheet.column("customers", "email") }),
        &[
            (
                "    // How to reach them\n    email varchar( 80 ) [ not null , unique ]   // lower case\n",
                "",
            ),
            ("(name, email)", "(name)"),
            ("        email [unique]\n", ""),
        ],
    );
    expect_in_shop(
        |sheet| json!({ "op": "column.delete", "id": sheet.column("customers", "level") }),
        &[(
            "    /* old */ level int [default: 1, note: 'From 1 to 5'] // stars\n",
            "",
        )],
    );
    // The relationship on another column's line goes, its line stays.
    expect_in_shop(
        |sheet| json!({ "op": "column.delete", "id": sheet.column("customers", "id") }),
        &[
            ("    id    int   [pk, increment]  // the key\n", ""),
            ("  int  [ref: > C.id]", "  int"),
        ],
    );
    expect_in_shop(
        |sheet| json!({ "op": "column.delete", "id": sheet.column("items", "order_id") }),
        &[
            ("[pk]\n    order_id int }", "[pk]\n    }"),
            (
                "// Links\nRef item_order: items.order_id > orders.id [delete: cascade] // with its items\n",
                "",
            ),
        ],
    );
}

// AC: CM-04.1
#[test]
fn a_moved_column_takes_its_comments_along() {
    expect_in_shop(
        |sheet| json!({ "op": "column.move", "id": sheet.column("customers", "email"), "index": 3 }),
        &[
            (
                "    // How to reach them\n    email varchar( 80 ) [ not null , unique ]   // lower case\n",
                "",
            ),
            (
                "// stars\n",
                "// stars\n    // How to reach them\n    email varchar( 80 ) [ not null , unique ]   // lower case\n",
            ),
        ],
    );
}

// AC: CM-04.1, CM-04.2, CM-04.3
#[test]
fn indexes_are_edited_line_by_line() {
    let update = |place: usize, set: Value| move |sheet: &Sheet| json!({ "op": "index.update", "id": sheet.index("customers", place), "set": set });
    expect_in_shop(
        update(0, json!({ "name": "by name" })),
        &[("\"by_name\"", "'by name'")],
    );
    expect_in_shop(
        update(0, json!({ "kind": "unique", "method": "btree" })),
        &[(
            "[name: \"by_name\"]",
            "[name: \"by_name\", unique, type: btree]",
        )],
    );
    expect_in_shop(
        update(1, json!({ "kind": "index" })),
        &[("        email [unique]", "        email")],
    );
    expect_in_shop(
        |sheet| {
            let name = sheet.column("customers", "name");
            json!({ "op": "index.update", "id": sheet.index("customers", 1), "set": { "comment": "x", "parts": [
                { "expression": "lower(email)", "order": "asc" },
                { "column_id": name, "order": "desc" },
            ] } })
        },
        &[(
            "        email [unique]",
            "        (`lower(email)`, name [desc]) [unique, note: 'x']",
        )],
    );
    expect_in_shop(
        |sheet| json!({ "op": "index.delete", "id": sheet.index("customers", 0) }),
        &[(
            "        // for the search\n        (name, email) [name: \"by_name\"]  // both\n",
            "",
        )],
    );
    let add = |sheet: &Sheet, table: &str, column: &str| {
        json!({ "op": "index.add", "table_id": sheet.table(table), "index": {
            "id": "new-index", "name": null, "kind": "unique", "method": null, "comment": "",
            "parts": [{ "column_id": sheet.column(table, column), "order": "asc" }],
        } })
    };
    expect_in_shop(
        |sheet| add(sheet, "customers", "level"),
        &[(
            "        email [unique]\n",
            "        email [unique]\n        level [unique]\n",
        )],
    );
    expect_in_shop(
        |sheet| add(sheet, "orders", "customer_id"),
        &[(
            "// no refunds\n    ]\n",
            "// no refunds\n    ]\n\n    Indexes {\n        customer_id [unique]\n    }\n",
        )],
    );
}

#[test]
fn a_renamed_schema_or_enum_is_followed_and_names_keep_their_meaning() {
    let text = "\
Enum shop.state {
  open // o
}

Table shop.orders {
  id int
  state shop.state [default: shop.state.open]
  other state
}

Table shop.users {
  id int [ref: > orders.id] // bare
}

Ref: public.logs.id > shop.\"users\".id
Table public.logs {
  id int
}
";
    let mut sheet = Sheet::new(text, Dialect::Postgresql);
    let schema_id = sheet.schema().schemas[0].id.clone();
    sheet.expect(
        json!({ "op": "schema.update", "id": schema_id, "set": { "name": "store" } }),
        &[
            ("Enum shop.state", "Enum store.state"),
            ("Table shop.orders", "Table store.orders"),
            ("Table shop.users", "Table store.users"),
            (
                "  state shop.state [default: shop.state.open]",
                "  state store.state [default: store.state.open]",
            ),
            ("shop.\"users\"", "store.\"users\""),
        ],
    );
    let enum_id = sheet.schema().enums[0].id.clone();
    sheet.expect(
        json!({ "op": "enum.update", "id": enum_id, "set": { "name": "phase" } }),
        &[
            ("Enum store.state", "Enum store.phase"),
            (
                "store.state [default: store.state.open]",
                "store.phase [default: store.phase.open]",
            ),
            ("  other state", "  other phase"),
        ],
    );
    // A new table takes the bare name, so the place that meant the other one says its schema.
    let logs = sheet.table("logs");
    sheet.expect(
        json!({ "op": "table.update", "id": logs, "set": { "name": "orders" } }),
        &[
            ("> orders.id", "> store.orders.id"),
            ("Table public.logs", "Table public.orders"),
            ("Ref: public.logs.id", "Ref: public.orders.id"),
        ],
    );
}

// AC: CM-04.2
#[test]
fn a_deleted_relationship_goes_from_wherever_it_is_written() {
    let text = "\
Table a {
  id int [pk]
  b_id int [not null, ref: > b.id] // to b
  c_id int
}
Table b {
  id int [pk]
}

// one line
Ref: a.c_id > b.id // its comment

// named
Ref both {
  // the first
  b.id - a.id [delete: cascade] // 1
  // the second
  a.c_id > a.id // 2
}
";
    let sheet = Sheet::new(text, Dialect::Postgresql);
    let delete = |place: usize| {
        let id = &sheet.schema().relationships[place].id;
        json!({ "op": "relationship.delete", "id": id })
    };
    for (place, old) in [
        (0, ", ref: > b.id"),
        (1, "// one line\nRef: a.c_id > b.id // its comment\n"),
        (3, "  // the second\n  a.c_id > a.id // 2\n"),
    ] {
        Sheet::new(text, Dialect::Postgresql).expect(delete(place), &[(old, "")]);
    }
    // The block's name is that of its first line, so it goes with it.
    Sheet::new(text, Dialect::Postgresql).expect(
        delete(2),
        &[
            ("Ref both {", "Ref {"),
            ("  // the first\n  b.id - a.id [delete: cascade] // 1\n", ""),
        ],
    );
}

#[test]
fn records_lose_the_values_of_a_deleted_column() {
    let text = "\
Table a {
  id int
  name text
  age int

  records {
    1, 'x', 3 // first
    2, 'y', 4
  }
}

Records a(name, id) {
  'z', 5
}
";
    let mut sheet = Sheet::new(text, Dialect::Postgresql);
    let operation = json!({ "op": "column.delete", "id": sheet.column("a", "name") });
    sheet.expect(
        operation,
        &[
            ("  name text\n", ""),
            ("1, 'x', 3", "1, 3"),
            ("2, 'y', 4", "2, 4"),
            ("(name, id)", "(id)"),
            ("'z', 5", "5"),
        ],
    );
    let operation = json!({ "op": "column.add", "table_id": sheet.table("a"), "column": {
        "id": "new", "name": "b c", "type": { "name": "int", "params": [], "array_dims": 0 }, "nullable": true } });
    sheet.expect(
        operation,
        &[
            ("  age int\n", "  age int\n  \"b c\" int [null]\n"),
            ("  records {", "  records (id, age) {"),
        ],
    );
}

/// What stands in no text is no reason to write the whole one again.
#[test]
fn a_diagram_no_text_can_say_keeps_its_comments() {
    let mut sheet = Sheet::new(&shop(), Dialect::Postgresql);
    let before = sheet.schema().clone();
    sheet.diagram.schema.tables[2].name = "orders".to_owned();
    let followed = sheet.follow(&before);
    assert!(followed.read.has_errors());
    assert!(!followed.is_written_again);
    assert!(sheet.text.contains("// who buys"));
    assert!(
        sheet
            .text
            .contains("Table orders {\n    id int [pk]\n    order_id int }")
    );
}

pub(super) fn schema_maker(seed: u64) -> SchemaMaker {
    SchemaMaker {
        random_state: seed,
        made_count: 0,
    }
}

/// Makes commands of tables, columns and indexes that look random.
struct Commands {
    maker: SchemaMaker,
}

impl Commands {
    fn next(&mut self, schema: &SchemaSection, number: usize) -> Option<Value> {
        let maker = &mut self.maker;
        let table = schema.tables.get(maker.below(schema.tables.len().max(1)))?;
        let column = table.columns.get(maker.below(table.columns.len().max(1)));
        let index = table.indexes.get(maker.below(table.indexes.len().max(1)));
        let type_name = ["int", "text", "varchar", "my type"][maker.below(4)];
        let column_type = json!({ "name": type_name, "params": [], "array_dims": maker.below(2) });
        let name = format!("{}_{number}", ["new", "New name", "select"][maker.below(3)]);
        let update =
            |set: Value| Some(json!({ "op": "column.update", "id": column?.id, "set": set }));
        match maker.below(22) {
            0 => Some(json!({ "op": "table.update", "id": table.id, "set": { "name": name } })),
            1 => Some(
                json!({ "op": "table.update", "id": table.id, "set": { "comment": (["", "it's", "a\nb"][maker.below(3)]) } }),
            ),
            2 => Some(
                json!({ "op": "table.update", "id": table.id, "set": { "color": ([json!(null), json!("#123456")][maker.below(2)]) } }),
            ),
            3 => Some(
                json!({ "op": "table.update", "id": table.id, "set": { "alias": ([json!(null), json!(format!("t{number}"))][maker.below(2)]) } }),
            ),
            4 => Some(json!({ "op": "table.delete", "id": table.id })),
            5 => Some(
                json!({ "op": "table.add", "table": { "id": format!("table-{number}"), "name": name, "group_id": table.group_id,
                "columns": [{ "id": format!("column-{number}"), "name": "id", "type": column_type }] } }),
            ),
            6 | 7 => Some(
                json!({ "op": "column.add", "table_id": table.id, "index": maker.below(table.columns.len() + 1),
                "column": { "id": format!("column-{number}"), "name": name, "type": column_type, "nullable": maker.flag(), "comment": "c" } }),
            ),
            8 | 9 => Some(json!({ "op": "column.delete", "id": column?.id })),
            10 => Some(
                json!({ "op": "column.move", "id": column?.id, "index": maker.below(table.columns.len()) }),
            ),
            11 => update(json!({ "name": name })),
            12 => update(json!({ "type": column_type })),
            13 => update(json!({ "nullable": maker.flag() })),
            14 => update(json!({ "unique": maker.flag() })),
            15 => update(json!({ "auto_increment": maker.flag() })),
            16 => update(json!({ "primary_key": maker.flag() })),
            17 => update(
                json!({ "default": ([json!(null), json!({ "kind": "string", "value": "it's" }), json!({ "kind": "number", "value": 2 })][maker.below(3)]) }),
            ),
            18 => update(json!({ "comment": (["", "x ] y", "a\nb"][maker.below(3)]) })),
            19 => Some(
                json!({ "op": "index.add", "table_id": table.id, "index": { "id": format!("index-{number}"), "name": name,
                "kind": "index", "method": null, "comment": "", "parts": [{ "column_id": column?.id, "order": "desc" }] } }),
            ),
            20 => Some(json!({ "op": "index.delete", "id": index?.id })),
            _ => Some(
                json!({ "op": "index.update", "id": index?.id, "set": { "kind": (["index", "unique"][maker.below(2)]), "name": ([json!(null), json!(name)][maker.below(2)]) } }),
            ),
        }
    }
}

/// Every comment that starts with `//` in the text.
pub(super) fn comments_in(text: &str) -> usize {
    text.matches("// ").count()
}

/// Runs `count` commands on a text and checks it after each. Gives how many ran.
fn check_random_commands(
    name: &str,
    text: &str,
    code_relationships: CodeRelationships,
    seed: u64,
    count: usize,
) -> usize {
    let mut sheet = Sheet::new(text, Dialect::Postgresql);
    sheet.diagram.settings.code_relationships = code_relationships;
    let mut commands = Commands {
        maker: schema_maker(seed),
    };
    let mut run_count = 0;
    for number in 0..count {
        let Some(command) = commands.next(sheet.schema(), number) else {
            continue;
        };
        let (before, text_before) = (sheet.schema().clone(), sheet.text.clone());
        if !sheet.run(std::slice::from_ref(&command)) {
            continue;
        }
        run_count += 1;
        let followed = sheet.follow(&before);
        let context = || {
            format!(
                "{name}, seed {seed}: {command}\n{text_before}\n=>\n{}",
                sheet.text
            )
        };
        assert!(
            !followed.read.has_errors(),
            "{:?}\n{}",
            followed.read.diagnostics,
            context()
        );
        assert_eq!(followed.rewritten_objects, 0, "{}", context());
        assert!(!followed.is_written_again, "{}", context());
        let differing = differing_ids(&followed.read.schema, sheet.schema());
        assert!(differing.is_empty(), "{differing:?} {}", context());
        let is_deleting = command["op"]
            .as_str()
            .is_some_and(|op| op.ends_with("delete"));
        // The names of a random schema can look like comments.
        if !is_deleting && name != "random schema" {
            // A setting on a line of its own takes the comment on that line along.
            let own_comments = usize::from(command["op"] == "column.update");
            let left = comments_in(&sheet.text) + own_comments;
            assert!(left >= comments_in(&text_before), "{}", context());
        }
    }
    run_count
}

/// Both places of a new relationship.
pub(super) const BOTH_PLACES: [CodeRelationships; 2] =
    [CodeRelationships::Separate, CodeRelationships::InColumn];

// AC: CM-04.1, CM-13.2
#[test]
fn random_commands_on_every_fixture_leave_a_text_that_says_the_diagram() {
    let mut run_count = 0;
    for (name, text) in valid_fixtures() {
        let read = ReadText::new(
            text.clone(),
            Dialect::Postgresql,
            &Sheet::new("", Dialect::Postgresql).diagram.schema,
            &mut || "id".to_owned(),
        );
        if read.has_errors() {
            continue;
        }
        // The texts of whole databases are long, so they get fewer commands.
        let count = if text.len() > 20_000 { 6 } else { 40 };
        for place in BOTH_PLACES {
            for seed in 0..3 {
                run_count += check_random_commands(&name, &text, place, seed, count);
            }
        }
    }
    assert!(run_count > 2_000, "only {run_count} commands ran");
}

// AC: CM-04.1
#[test]
fn random_commands_on_the_shop_leave_a_text_that_says_the_diagram() {
    for seed in 0..60 {
        for text in [
            shop(),
            shop().replace("    ", "\t"),
            shop().replace('\n', "\r\n"),
        ] {
            for place in BOTH_PLACES {
                check_random_commands("shop", &text, place, seed, 30);
            }
        }
    }
}

// AC: CM-04.1
#[test]
fn random_commands_on_random_schemas_leave_a_text_that_says_the_diagram() {
    for seed in 0..150 {
        let schema = schema_maker(seed).schema();
        let text = write_dbml(&schema);
        let empty = Sheet::new("", Dialect::Postgresql).diagram.schema;
        let mut id_count = 0;
        let read = ReadText::new(text.clone(), Dialect::Postgresql, &empty, &mut || {
            id_count += 1;
            id_count.to_string()
        });
        if !read.has_errors() {
            for place in BOTH_PLACES {
                check_random_commands("random schema", &text, place, seed, 25);
            }
        }
    }
}
