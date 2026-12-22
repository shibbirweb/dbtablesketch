//! Relationships, groups, sticky notes, records and the project, on small texts, and the writer's
//! text with every branch.

use std::collections::HashMap;
use std::time::{Duration, Instant};

use serde_json::Value;

use super::mapping::{ProjectDetails, map_to_schema};
use super::mapping_tests::schema_of;
use super::parser::parse;
use crate::model::{
    Dialect, FontSize, Id, IndexPart, RecordValue, ReferentialAction, Relationship,
    RelationshipEnd, RelationshipKind, SchemaSection, SortOrder,
};

/// Tables `a` and `b` with the columns `x`, `y` and `z`, then `rest`.
fn with_two_tables(rest: &str) -> String {
    let columns = "x int\n  y int\n  z int";
    format!("Table a {{\n  {columns}\n}}\nTable b {{\n  {columns}\n}}\n{rest}\n")
}

/// `schema.table.(columns)` of an end, with the names of its ids.
fn end_text(schema: &SchemaSection, end: &RelationshipEnd) -> String {
    let table = schema
        .tables
        .iter()
        .find(|table| table.id == end.table_id)
        .expect("a table of the schema");
    let column_names: Vec<&str> = end
        .column_ids
        .iter()
        .map(|column_id| {
            let column = table.columns.iter().find(|column| column.id == *column_id);
            column.expect("a column of the table").name.as_str()
        })
        .collect();
    let schema_name = schema
        .schemas
        .iter()
        .find(|namespace| Some(&namespace.id) == table.schema_id.as_ref())
        .map(|namespace| format!("{}.", namespace.name))
        .unwrap_or_default();
    format!("{schema_name}{}.{}", table.name, column_names.join("+"))
}

/// A relationship in one line: its ends as stored, `?` beside an optional one.
fn link_text(schema: &SchemaSection, relationship: &Relationship) -> String {
    let sign = match relationship.kind {
        RelationshipKind::ManyToOne => ">",
        RelationshipKind::OneToOne => "-",
        RelationshipKind::ManyToMany => "<>",
    };
    let mark = |is_optional: bool| if is_optional { "?" } else { "" };
    format!(
        "{} {}{sign}{} {}",
        end_text(schema, &relationship.from),
        mark(relationship.from_optional),
        mark(relationship.to_optional),
        end_text(schema, &relationship.to),
    )
}

fn links_of(source: &str) -> Vec<String> {
    let schema = schema_of(source);
    schema
        .relationships
        .iter()
        .map(|relationship| link_text(&schema, relationship))
        .collect()
}

/// The names of the tables in each group.
fn grouped_tables(schema: &SchemaSection) -> Vec<(&str, Vec<&str>)> {
    schema
        .groups
        .iter()
        .map(|group| {
            let members = schema
                .tables
                .iter()
                .filter(|table| table.group_id.as_ref() == Some(&group.id))
                .map(|table| table.name.as_str())
                .collect();
            (group.name.as_str(), members)
        })
        .collect()
}

/// The names of the columns that the only table's records fill, and the rows.
fn records_of(source: &str) -> Option<(Vec<String>, Vec<Vec<RecordValue>>)> {
    let schema = schema_of(source);
    let [table] = schema.tables.as_slice() else {
        panic!("one table, not {:?}", schema.tables);
    };
    let records = table.records.clone()?;
    let column_names = records
        .columns
        .iter()
        .map(|column_id| {
            let column = table.columns.iter().find(|column| column.id == *column_id);
            column.expect("a column of the table").name.clone()
        })
        .collect();
    Some((column_names, records.rows))
}

fn text(value: &str) -> RecordValue {
    RecordValue::Text(value.to_owned())
}

fn number(value: f64) -> RecordValue {
    RecordValue::Number(value)
}

// AC: CM-03.2
#[test]
fn every_operator_is_stored_from_the_side_with_the_foreign_key() {
    let cases = [
        (">", "a.x > b.y"),
        ("?>", "a.x ?> b.y"),
        (">?", "a.x >? b.y"),
        ("?>?", "a.x ?>? b.y"),
        // One to many has its sides swapped, and the marks go with them.
        ("<", "b.y > a.x"),
        ("?<", "b.y >? a.x"),
        ("<?", "b.y ?> a.x"),
        ("?<?", "b.y ?>? a.x"),
        ("-", "a.x - b.y"),
        ("?-", "a.x ?- b.y"),
        ("-?", "a.x -? b.y"),
        ("?-?", "a.x ?-? b.y"),
        ("<>", "a.x <> b.y"),
        ("?<>", "a.x ?<> b.y"),
        ("<>?", "a.x <>? b.y"),
        ("?<>?", "a.x ?<>? b.y"),
    ];
    for (operator, stored) in cases {
        let short_form = with_two_tables(&format!("Ref: a.x {operator} b.y"));
        assert_eq!(links_of(&short_form), [stored], "{operator}");
        let long_form = with_two_tables(&format!("Ref {{\n  a.x {operator} b.y\n}}"));
        assert_eq!(links_of(&long_form), [stored], "{operator}");
        let on_the_column =
            format!("Table a {{ x int [ref: {operator} b.y] }}\nTable b {{ y int }}");
        assert_eq!(links_of(&on_the_column), [stored], "{operator}");
    }
}

// AC: CM-03.2
#[test]
fn a_relationship_keeps_its_name_and_settings() {
    let schema = schema_of(&with_two_tables(
        "Ref \"a to b\" [color: #abc, note: 'block', delete: cascade] {
  a.x > b.x [delete: SET NULL, update: Set  Default, note: 'line']
  a.y > b.y [color: #AABBCC, update: no action]
}
Ref: a.z > b.z [delete: restrict, update: explode, color: #abcd]",
    ));
    let [first, second, third] = schema.relationships.as_slice() else {
        panic!("three relationships, not {:?}", schema.relationships);
    };
    assert_eq!(first.name.as_deref(), Some("a to b"));
    assert_eq!(first.on_delete, Some(ReferentialAction::SetNull));
    assert_eq!(first.on_update, Some(ReferentialAction::SetDefault));
    assert_eq!(first.color.as_deref(), Some("#abc"));
    assert_eq!(first.comment, "line");
    assert_eq!(second.name, None);
    assert_eq!(second.on_delete, Some(ReferentialAction::Cascade));
    assert_eq!(second.on_update, Some(ReferentialAction::NoAction));
    assert_eq!(second.color.as_deref(), Some("#AABBCC"));
    assert_eq!(second.comment, "block");
    assert_eq!(third.on_delete, Some(ReferentialAction::Restrict));
    assert_eq!((third.on_update, &third.color), (None, &None));
}

#[test]
fn relationships_on_columns_come_before_those_of_blocks() {
    let source = "Ref: a.x > b.x
Table b { x int [ref: - c.x] }
Table a { x int [ref: > c.x, ref: <> c.y] }
Table c {
  x int
  y int
}";
    assert_eq!(
        links_of(source),
        ["b.x - c.x", "a.x > c.x", "a.x <> c.y", "a.x > b.x"]
    );
}

#[test]
fn a_second_column_of_one_name_keeps_its_own_ref() {
    let schema = schema_of("Table a {\n  x int\n  x int [ref: > b.y]\n}\nTable b { y int }");
    assert_eq!(
        schema.relationships[0].from.column_ids,
        [schema.tables[0].columns[1].id.clone()]
    );
}

#[test]
fn a_table_is_found_by_its_name_its_alias_or_anywhere() {
    let tables = "Table users { id int }
Table sales.users as su { id int }
Table sales.orders as users { id int }
Table stock.items { id int }
Table stock.kinds { id int }
Table log.kinds { id int }
Table stock.items { other int }
Table start { id int }
";
    let cases = [
        ("users.id", Some("users.id")),
        ("public.users.id", Some("users.id")),
        ("sales.users.id", Some("sales.users.id")),
        ("su.id", Some("sales.users.id")),
        ("items.id", Some("stock.items.id")),
        ("shop.stock.items.id", Some("stock.items.id")),
        ("kinds.id", None),
        ("log.kinds.id", Some("log.kinds.id")),
        ("public.items.id", None),
        ("sales.su.id", None),
        ("Users.id", None),
        ("items.other", None),
        ("id", None),
    ];
    for (written, found) in cases {
        let links = links_of(&format!("{tables}Ref: start.id > {written}"));
        let expected: Vec<String> = found
            .iter()
            .map(|found| format!("start.id > {found}"))
            .collect();
        assert_eq!(links, expected, "{written}");
    }
}

// AC: CM-03.2
#[test]
fn a_composite_relationship_keeps_the_order_of_its_columns() {
    assert_eq!(
        links_of(&with_two_tables("Ref: a.(y, x) < b.(z, \"y\")")),
        ["b.z+y > a.y+x"]
    );
    assert_eq!(
        links_of(&with_two_tables("Ref: a.(x) > public.b.y")),
        ["a.x > b.y"]
    );
}

#[test]
fn a_relationship_with_a_missing_part_is_left_out() {
    for line in [
        "a.x > gone.y",
        "gone.x > b.y",
        "a.gone > b.y",
        "a.x > b.gone",
        "a.(x, gone) > b.(x, y)",
        "a.(x, y) > b.x",
        "a.() > b.()",
        "a.x >",
        "a.x",
        "a.x b.y",
        "x > b.y",
        "a. > b.y",
    ] {
        let source = with_two_tables(&format!("Ref {{\n  {line}\n  a.z > b.z\n}}"));
        assert_eq!(links_of(&source), ["a.z > b.z"], "{line}");
    }
    assert!(links_of("Table a {\n  x int [ref: > gone.y, ref: >, ref: 'a']\n}").is_empty());
}

#[test]
fn a_name_stays_with_the_first_line_of_its_block() {
    let schema = schema_of(&with_two_tables(
        "Ref link {\n  a.x > gone.x\n  a.y > b.y\n}",
    ));
    assert_eq!(schema.relationships.len(), 1);
    assert_eq!(schema.relationships[0].name, None);
}

#[test]
fn a_link_written_twice_is_made_once() {
    let source = "Table a { x int [ref: > b.x] }
Table b {
  x int [ref: < a.x]
  y int
}
Ref again: a.x > b.x
Ref other: b.x - a.x
Ref: b.(x, y) > c.(x, y)
Ref: c.(y, x) < b.(y, x)
Ref: b.(x, y) > c.(y, x)
Table c {
  x int
  y int
}";
    assert_eq!(
        links_of(source),
        ["a.x > b.x", "b.x+y > c.x+y", "b.x+y > c.y+x"]
    );
    assert_eq!(schema_of(source).relationships[0].name, None);
}

// AC: CM-03.2
#[test]
fn a_group_holds_its_tables_color_and_note() {
    let schema = schema_of(
        "TableGroup shop [color: #3498DB, note: 'header'] {
  a
  sales.b
  alias_of_c
  gone
  Note: 'body'
}
Table a { id int }
Table sales.b { id int }
Table c as alias_of_c { id int }
Table d { id int }
TableGroup \"second group\" [note: 'only here'] {
  a
  d
}
TableGroup empty {
}
TableGroup {
  d
}",
    );
    assert_eq!(
        grouped_tables(&schema),
        [
            ("shop", vec!["a", "b", "c"]),
            // `a` stays in the first group that names it (D19).
            ("second group", vec!["d"]),
            ("empty", vec![]),
        ]
    );
    assert_eq!(schema.groups[0].color.as_deref(), Some("#3498DB"));
    assert_eq!(schema.groups[0].comment, "body");
    assert_eq!(schema.groups[1].color, None);
    assert_eq!(schema.groups[1].comment, "only here");
}

// AC: CM-03.2
#[test]
fn a_sticky_note_has_its_name_and_text_and_the_apps_color() {
    let schema = schema_of(
        "Note \"to do\" [color: #F4D03F] {\n  '''\n  one\n  two\n  '''\n}\nNote short: 'text'\n\
         Note empty {\n}",
    );
    let notes: Vec<(Option<&str>, &str)> = schema
        .notes
        .iter()
        .map(|note| (note.name.as_deref(), note.content.as_str()))
        .collect();
    assert_eq!(
        notes,
        [
            (Some("to do"), "one\ntwo"),
            (Some("short"), "text"),
            (Some("empty"), ""),
        ]
    );
    for note in &schema.notes {
        assert_eq!(note.color, "yellow");
        assert_eq!(note.font_size, FontSize::M);
        assert_eq!(note.group_id, None);
    }
}

// AC: CM-03.2
#[test]
fn records_take_every_kind_of_value() {
    let source = "Table t { a int }\nRecords t(a) {
  'it\\'s'
  \"quoted\"
  -1.5e3
  TRUE
  false
  Null
  `now()`
  Status.active
  on hold
  'true'
  1e999
}";
    let values = [
        text("it's"),
        text("quoted"),
        number(-1500.0),
        RecordValue::Boolean(true),
        RecordValue::Boolean(false),
        RecordValue::Null,
        RecordValue::Expression {
            expression: "now()".to_owned(),
        },
        text("active"),
        text("on hold"),
        text("true"),
        RecordValue::Null,
    ];
    let rows = values.into_iter().map(|value| vec![value]).collect();
    assert_eq!(records_of(source), Some((vec!["a".to_owned()], rows)));
}

// AC: CM-03.2
#[test]
fn record_rows_fit_their_columns() {
    let source = "Table t {
  a int
  b int
  c int
  records (c, gone, a, c) {
    1, 2, 3, 4
    5
    6, 7, 8, 9, 10
    , , 11
    12, 13,
  }
}";
    let null = || RecordValue::Null;
    let rows = vec![
        vec![number(1.0), number(3.0)],
        vec![number(5.0), null()],
        vec![number(6.0), number(8.0)],
        vec![null(), number(11.0)],
        vec![number(12.0), null()],
    ];
    assert_eq!(
        records_of(source),
        Some((vec!["c".to_owned(), "a".to_owned()], rows))
    );
}

#[test]
fn records_of_one_table_are_joined_in_the_order_of_the_text() {
    let source = "Records t(b) {
  1
}
Table t {
  a int
  b int
  records {
    2, 3
  }
}
Records t(gone) {
  4
}
Records t(a) {
  5
}";
    let null = || RecordValue::Null;
    let rows = vec![
        vec![number(1.0), null()],
        vec![number(3.0), number(2.0)],
        vec![null(), number(5.0)],
    ];
    assert_eq!(
        records_of(source),
        Some((vec!["b".to_owned(), "a".to_owned()], rows))
    );
}

#[test]
fn records_need_columns_but_no_rows() {
    let with_records = |records: &str| records_of(&format!("Table t {{ a int }}\n{records}"));
    assert_eq!(
        with_records("Records t(a) {\n}"),
        Some((vec!["a".to_owned()], vec![]))
    );
    for records in [
        "",
        "Records t(gone) {\n  1\n}",
        "Records t() {\n  1\n}",
        "Records t {\n  1\n}",
        "Records gone(a) {\n  1\n}",
    ] {
        assert_eq!(with_records(records), None, "{records}");
    }
    assert_eq!(records_of("Table t {\n  records {\n    1\n  }\n}"), None);
}

// AC: CM-03.8
#[test]
fn the_first_project_gives_its_name_note_and_database() {
    let project_of = |source: &str| map_to_schema(&parse(source), Dialect::Postgresql).project;
    assert_eq!(
        project_of(
            "Table t { id int }\nProject \"my shop\" {\n  Database_Type: 'MySQL'\n  \
             other: 'x'\n  Note: 'All of it'\n}\nProject second {\n  Note: 'no'\n}"
        ),
        Some(ProjectDetails {
            name: Some("my shop".to_owned()),
            note: Some("All of it".to_owned()),
            database_type: Some("MySQL".to_owned()),
        })
    );
    assert_eq!(
        project_of("Project {\n}"),
        Some(ProjectDetails {
            name: None,
            note: None,
            database_type: None,
        })
    );
    assert_eq!(project_of("Table t { id int }"), None);
}

/// The document that the writer's text of `schema` can stand for: what DBML cannot say, or our
/// writer does not write yet, is taken out.
fn as_dbml_can_say(mut schema: SchemaSection) -> SchemaSection {
    let known_columns: HashMap<Id, Vec<Id>> = schema
        .tables
        .iter()
        .map(|table| {
            let column_ids = table.columns.iter().map(|column| column.id.clone());
            (table.id.clone(), column_ids.collect())
        })
        .collect();
    let is_known_end = |end: &RelationshipEnd| {
        known_columns
            .get(&end.table_id)
            .is_some_and(|known| end.column_ids.iter().all(|id| known.contains(id)))
    };
    // An empty text is written as none.
    let clear_empty_text = |text: &mut Option<String>| {
        text.take_if(|text| text.is_empty());
    };
    for table in &mut schema.tables {
        clear_empty_text(&mut table.alias);
        clear_empty_text(&mut table.color);
        for column in &mut table.columns {
            // DBML has only `increment` for an identity.
            if column.identity.take().is_some() {
                column.auto_increment = true;
            }
        }
        for index in &mut table.indexes {
            clear_empty_text(&mut index.name);
            clear_empty_text(&mut index.method);
            // A column that no table has is written as its id, which names nothing.
            index.parts.retain(|part| match part {
                IndexPart::Column { column_id, .. } => known_columns[&table.id].contains(column_id),
                IndexPart::Expression { .. } => true,
            });
            for part in &mut index.parts {
                // The writer does not write `desc` yet (part 6 of the dbml-parser plan).
                match part {
                    IndexPart::Column { order, .. } | IndexPart::Expression { order, .. } => {
                        *order = SortOrder::Asc;
                    }
                }
            }
        }
    }
    // So is a column of a relationship; one to a missing table is not written.
    schema
        .relationships
        .retain(|relationship| is_known_end(&relationship.from) && is_known_end(&relationship.to));
    for relationship in &mut schema.relationships {
        clear_empty_text(&mut relationship.name);
    }
    for (position, note) in schema.notes.iter_mut().enumerate() {
        // DBML's sticky notes need a name, so the writer gives them one.
        note.name
            .get_or_insert_with(|| format!("note_{}", position + 1));
    }
    schema
}

/// The schema as JSON with its ids counted up in the order its objects stand in it.
fn with_ids_by_order(schema: &SchemaSection) -> Value {
    fn collect_ids(value: &Value, new_ids: &mut HashMap<String, String>) {
        match value {
            Value::Object(fields) => {
                if let Some(Value::String(id)) = fields.get("id") {
                    let new_id = format!("object-{}", new_ids.len() + 1);
                    assert_eq!(new_ids.insert(id.clone(), new_id), None, "{id} twice");
                }
                fields
                    .values()
                    .for_each(|field| collect_ids(field, new_ids));
            }
            Value::Array(items) => items.iter().for_each(|item| collect_ids(item, new_ids)),
            _ => {}
        }
    }
    fn replace_ids(value: &mut Value, is_id: bool, new_ids: &HashMap<String, String>) {
        match value {
            Value::Object(fields) => {
                for (name, field) in fields.iter_mut() {
                    let holds_ids = name == "id" || name.ends_with("_id") || name == "column_ids";
                    replace_ids(field, holds_ids, new_ids);
                }
            }
            Value::Array(items) => {
                for item in items {
                    replace_ids(item, is_id, new_ids);
                }
            }
            Value::String(id) if is_id => *id = new_ids[id.as_str()].clone(),
            _ => {}
        }
    }
    let mut value = serde_json::to_value(schema).expect("a value");
    let mut new_ids = HashMap::new();
    collect_ids(&value, &mut new_ids);
    replace_ids(&mut value, false, &new_ids);
    value
}

// AC: CM-03.2
#[test]
fn every_branch_text_maps_to_the_document_it_was_written_from() {
    let written_from: SchemaSection =
        serde_json::from_str(include_str!("every-branch-schema.json")).expect("a schema");
    let mapped = schema_of(include_str!("every-branch-schema.dbml"));
    assert_eq!(
        with_ids_by_order(&mapped),
        with_ids_by_order(&as_dbml_can_say(written_from))
    );
}

#[test]
fn the_time_grows_with_the_text() {
    const TABLE_COUNT: usize = 2000;
    let mut source = String::new();
    for position in 0..TABLE_COUNT {
        let next = (position + 1) % TABLE_COUNT;
        source.push_str(&format!(
            "Table table_{position} {{\n  id int [pk]\n  next_id int [ref: > table_{next}.id]\n  \
             other_id int\n}}\nRef: table_{position}.other_id > table_{next}.id\n\
             TableGroup group_{position} {{\n  table_{position}\n}}\n"
        ));
    }
    let start = Instant::now();
    let schema = schema_of(&source);
    let duration = start.elapsed();
    assert_eq!(schema.relationships.len(), 2 * TABLE_COUNT);
    assert!(schema.tables.iter().all(|table| table.group_id.is_some()));
    // Wide on purpose: a debug build on a busy machine takes well under a tenth of it.
    assert!(duration < Duration::from_secs(10), "{duration:?}");
}
