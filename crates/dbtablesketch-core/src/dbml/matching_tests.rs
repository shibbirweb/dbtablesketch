//! A text read again keeps the ids and the details of what is still there (CM-03.4).

use std::collections::HashMap;

use super::mapping_tests::{fixtures_folder, schema_in, schema_of};
use super::round_trip_tests::{SchemaMaker, as_dbml_can_say, schema_in_json, with_ids_by_order};
use super::{keep_known_objects, write_dbml};
use crate::model::{
    Check, ColumnType, Diagram, Dialect, FontSize, Group, Id, Identity, IndexPart, Note, Schema,
    SchemaSection, Table,
};

/// Reads `text` over `previous`, with `new-1`, `new-2` and so on for what is new.
fn read_over(text: &str, previous: &SchemaSection, dialect: Dialect) -> SchemaSection {
    let mut new_count = 0;
    let mut new_id = || {
        new_count += 1;
        format!("new-{new_count}")
    };
    let kept = keep_known_objects(schema_in(text, dialect), previous, &mut new_id);
    // This also fails for an id that stands twice, and for a reference to one that is not there.
    with_ids_by_order(&kept);
    assert!(!format!("{kept:?}").contains("\"dbml-"), "{kept:?}");
    kept
}

fn read_text_over(text: &str, previous: &SchemaSection) -> SchemaSection {
    read_over(text, previous, Dialect::Postgresql)
}

/// The ids of the tables with their names, in order.
fn table_ids(schema: &SchemaSection) -> Vec<(&str, &str)> {
    let tables = schema.tables.iter();
    tables
        .map(|table| (table.name.as_str(), table.id.as_str()))
        .collect()
}

/// The ids of a table's columns with their names, in order.
fn column_ids(table: &Table) -> Vec<(&str, &str)> {
    let columns = table.columns.iter();
    columns
        .map(|column| (column.name.as_str(), column.id.as_str()))
        .collect()
}

/// The schema of `text`, each object with a new id.
fn first_read(text: &str) -> SchemaSection {
    let nothing = schema_of("");
    // The ids of a later read start at `new-1` again.
    let json = serde_json::to_string(&read_text_over(text, &nothing)).expect("JSON");
    schema_in_json(&json.replace("\"new-", "\"old-"))
}

fn every_field() -> Diagram {
    let text =
        include_str!("../../../../packages/file-format/fixtures/valid/every-field.dbts.json");
    serde_json::from_str(text).expect("a diagram")
}

/// `text` with `old` replaced, which it has to hold.
fn replaced(text: &str, old: &str, new: &str) -> String {
    assert!(text.contains(old), "{old} in {text}");
    text.replace(old, new)
}

// AC: CM-03.4
#[test]
fn a_renamed_table_and_column_keep_their_ids_and_layout() {
    let diagram = every_field();
    let previous = &diagram.schema;
    let text = write_dbml(previous);
    let table_renamed = replaced(&text, "core.orders", "core.purchases");
    let both_renamed = replaced(&table_renamed, "customer_id bigint", "buyer_id bigint");
    let both_renamed = replaced(&both_renamed, "(customer_id, line", "(buyer_id, line");
    let both_renamed = replaced(&both_renamed, "purchases.customer_id", "purchases.buyer_id");
    let both_renamed = replaced(&both_renamed, "profiles.customer_id", "profiles.buyer_id");

    let mut expected = previous.clone();
    expected.tables[1].name = "purchases".to_owned();
    let after_table = read_over(&table_renamed, previous, Dialect::Mysql);
    assert_eq!(after_table, expected);
    expected.tables[1].columns[2].name = "buyer_id".to_owned();
    expected.tables[2].columns[0].name = "buyer_id".to_owned();
    // Both at once, and one after the other.
    assert_eq!(read_over(&both_renamed, previous, Dialect::Mysql), expected);
    assert_eq!(
        read_over(&both_renamed, &after_table, Dialect::Mysql),
        expected
    );

    let layout = &diagram.layout;
    let has_place = |id: &Id| {
        layout.tables.contains_key(id)
            || layout.groups.contains_key(id)
            || layout.notes.contains_key(id)
            || layout.relationships.contains_key(id)
    };
    assert!(expected.tables.iter().all(|table| has_place(&table.id)));
    assert!(expected.groups.iter().all(|group| has_place(&group.id)));
    assert!(expected.notes.iter().all(|note| has_place(&note.id)));
    assert!(
        expected
            .relationships
            .iter()
            .all(|found| has_place(&found.id))
    );
}

const SHOP: &str = "\
Enum state {
  on
  off
}
Table users {
  id int [pk]
  name text
}
Table posts {
  id int [pk]
  user_id int
  state state
  Indexes { (user_id, id) }
}
Table tags {
  id int [pk]
}
Ref: posts.user_id > users.id
TableGroup blog { posts }
Note hello { 'Hi' }
";

// AC: CM-03.4
#[test]
fn renamed_enums_groups_and_notes_keep_their_ids() {
    let previous = first_read(SHOP);
    let text = replaced(SHOP, "state state", "state mode");
    let text = replaced(&text, "Enum state", "Enum mode");
    let text = replaced(&text, "TableGroup blog", "TableGroup writing");
    let text = replaced(&text, "Note hello", "Note welcome");
    let mut expected = previous.clone();
    expected.enums[0].name = "mode".to_owned();
    expected.groups[0].name = "writing".to_owned();
    expected.notes[0].name = Some("welcome".to_owned());
    assert_eq!(read_text_over(&text, &previous), expected);
}

// AC: CM-03.4
#[test]
fn blocks_that_come_go_or_move_leave_the_other_ids() {
    let previous = first_read(SHOP);
    let old_ids: HashMap<&str, &str> = table_ids(&previous).into_iter().collect();

    let added = read_text_over(&format!("Table first {{ id int }}\n{SHOP}"), &previous);
    assert!(added.tables[0].id.starts_with("new-"));
    assert_eq!(added.tables[1..], previous.tables[..]);
    assert_eq!(added.relationships, previous.relationships);

    let removed = replaced(SHOP, "Table tags {\n  id int [pk]\n}\n", "");
    let removed = read_text_over(&removed, &previous);
    assert_eq!(removed.tables, previous.tables[..2]);

    // Two tables that swap their places are not renamed.
    let swapped = replaced(SHOP, "Table users {", "Table other {");
    let swapped = replaced(&swapped, "Table tags {", "Table users {");
    let swapped = replaced(&swapped, "Table other {", "Table tags {");
    let swapped = read_text_over(&swapped, &previous);
    assert_eq!(
        table_ids(&swapped),
        ["tags", "posts", "users"].map(|name| (name, old_ids[name]))
    );

    // An enum's values have no ids, so one more changes nothing else.
    let with_value = replaced(SHOP, "  off\n", "  paused\n  off\n");
    let with_value = read_text_over(&with_value, &previous);
    assert_eq!(with_value.enums[0].values.len(), 3);
    assert_eq!(with_value.enums[0].id, previous.enums[0].id);
    assert_eq!(with_value.tables, previous.tables);
}

// AC: CM-03.4
#[test]
fn columns_that_come_go_or_move_leave_the_other_ids() {
    let previous = first_read("Table t {\n  a int\n  b int\n  c int\n}");
    let old_ids: HashMap<&str, &str> = column_ids(&previous.tables[0]).into_iter().collect();
    for (names, known_names) in [
        (["c", "a", "b"].as_slice(), ["c", "a", "b"].as_slice()),
        (&["a", "c"], &["a", "c"]),
        (&["a", "new", "b", "c"], &["a", "b", "c"]),
        // Two renames at once, or one beside a column that came, are not guessed.
        (&["x", "b", "y"], &["b"]),
        (&["x", "b", "c", "y"], &["b", "c"]),
        // One in its place is.
        (&["a", "x", "c"], &["a", "c"]),
    ] {
        let lines: Vec<String> = names.iter().map(|name| format!("  {name} int\n")).collect();
        let read = read_text_over(&format!("Table t {{\n{}}}", lines.concat()), &previous);
        assert_eq!(read.tables[0].id, previous.tables[0].id);
        for (name, id) in column_ids(&read.tables[0]) {
            if known_names.contains(&name) {
                assert_eq!(id, old_ids[name], "{name} of {names:?}");
            } else if names == ["a", "x", "c"] {
                assert_eq!(id, old_ids["b"]);
            } else {
                assert!(id.starts_with("new-"), "{name} of {names:?} has {id}");
            }
        }
    }
}

// AC: CM-03.4
#[test]
fn two_renames_or_one_beside_a_new_table_are_not_guessed() {
    let previous = first_read(SHOP);
    let one = replaced(SHOP, "Table tags", "Table labels");
    let two = replaced(&one, "users", "people");
    let two = read_text_over(&two, &previous);
    assert!(two.tables[0].id.starts_with("new-"));
    assert_eq!(two.tables[1].id, previous.tables[1].id);
    assert!(two.tables[2].id.starts_with("new-"));
    // Its relationship links another column now.
    assert!(two.relationships[0].id.starts_with("new-"));

    let beside_new = read_text_over(&format!("{one}Table more {{ id int }}\n"), &previous);
    assert_eq!(beside_new.tables[..2], previous.tables[..2]);
    assert!(beside_new.tables[2].id.starts_with("new-"));
    assert!(beside_new.tables[3].id.starts_with("new-"));
}

// AC: CM-03.4
#[test]
fn a_table_or_enum_whose_schema_changes_in_its_place_keeps_its_id_and_layout() {
    let diagram = every_field();
    let previous = &diagram.schema;
    let text = write_dbml(previous);
    // Into a schema, `core.profiles`, and out of one, `orders`.
    let into_schema = replaced(&text, "Table profiles", "Table core.profiles");
    let into_schema = replaced(&into_schema, "Ref: profiles.", "Ref: core.profiles.");
    let out_of_schema = replaced(&text, "core.orders", "orders");
    for (changed_text, place, schema_id) in [
        (&into_schema, 2, Some(previous.schemas[0].id.clone())),
        (&out_of_schema, 1, None),
    ] {
        let mut expected = previous.clone();
        expected.tables[place].schema_id = schema_id;
        // The columns, indexes, relationships and all else stay with it.
        let read = read_over(changed_text, previous, Dialect::Mysql);
        assert_eq!(read, expected);
        assert!(diagram.layout.tables.contains_key(&read.tables[place].id));
        // And back again.
        assert_eq!(&read_over(&text, &read, Dialect::Mysql), previous);
    }

    // Another name and a schema that is new, both at once.
    let previous =
        first_read("Enum state {\n  on\n}\nTable users { id int }\nTable items { id int }");
    let moved = read_text_over(
        "Enum shop.mode {\n  on\n}\nTable core.people { id int }\nTable items { id int }",
        &previous,
    );
    assert_eq!(moved.enums[0].id, previous.enums[0].id);
    assert_eq!(moved.tables[0].id, previous.tables[0].id);
    assert_eq!(moved.tables[0].columns, previous.tables[0].columns);
    assert_eq!(moved.tables[1], previous.tables[1]);
    let schema_names: Vec<&str> = moved.schemas.iter().map(|found| &*found.name).collect();
    assert_eq!(schema_names, ["shop", "core"]);
    // Two at once are not guessed.
    let both = read_text_over(
        "Table core.users { id int }\nTable core.items { id int }",
        &previous,
    );
    assert!(both.tables.iter().all(|table| table.id.starts_with("new-")));
    // A schema that lost its last table leaves with it.
    let back = read_text_over("Table people { id int }\nTable items { id int }", &moved);
    assert_eq!(back.tables[0].id, previous.tables[0].id);
    assert_eq!(back.schemas, []);
}

// AC: CM-03.4
#[test]
fn relationships_are_known_by_their_name_or_their_columns() {
    let tables = "Table a { x int\n y int }\nTable b { x int\n y int }\n";
    let previous = first_read(&format!(
        "{tables}Ref first: a.x > b.x\nRef: a.y > b.y\nRef twice: a.x > b.y\nRef twice: a.y > b.x"
    ));
    let id_of = |place: usize| previous.relationships[place].id.clone();
    let ids_of = |lines: &str| -> Vec<Id> {
        let read = read_text_over(&format!("{tables}{lines}"), &previous);
        let relationships = read.relationships.into_iter();
        relationships.map(|found| found.id).collect()
    };
    // From the other side, without its name, in another order.
    assert_eq!(
        ids_of("Ref: b.y < a.y\nRef: b.x < a.x"),
        [id_of(1), id_of(0)]
    );
    // A name keeps its line when the columns change.
    assert_eq!(ids_of("Ref first: a.x > a.y"), [id_of(0)]);
    // A name that two have says nothing.
    assert_eq!(
        ids_of("Ref twice: a.y > b.x\nRef twice: a.x > b.y"),
        [id_of(3), id_of(2)]
    );
    assert_eq!(ids_of("Ref: a.x > a.y"), ["new-1"]);
}

// AC: CM-03.4
#[test]
fn indexes_and_checks_are_known_by_their_name_or_what_they_say() {
    let table = |lines: &str| format!("Table t {{\n  a int\n  b int\n{lines}\n}}");
    let previous = first_read(&table(
        "  Indexes {\n    a [name: 'one']\n    (a, b)\n    b [unique]\n  }\n  \
         Checks {\n    `a > 0` [name: 'positive']\n    `b > 0`\n  }",
    ));
    let known = &previous.tables[0];
    let read = read_text_over(
        &table(
            "  Indexes {\n    b [unique, name: 'two']\n    (b, a)\n    b [name: 'one']\n    \
             (a, b) [note: 'n']\n  }\n  \
             Checks {\n    `b > 0` [name: 'other']\n    `a > 1` [name: 'positive']\n    `a > 0`\n  }",
        ),
        &previous,
    );
    let index_ids: Vec<&str> = read.tables[0]
        .indexes
        .iter()
        .map(|index| &*index.id)
        .collect();
    assert_eq!(
        index_ids,
        [
            &known.indexes[2].id,
            "new-1",
            &known.indexes[0].id,
            &known.indexes[1].id
        ]
    );
    let check_ids: Vec<&str> = read.tables[0]
        .checks
        .iter()
        .map(|check| &*check.id)
        .collect();
    assert_eq!(
        check_ids,
        [&*known.checks[1].id, &known.checks[0].id, "new-2"]
    );
}

/// Gives a schema all that DBML cannot say, for what random numbers pick.
fn add_details(schema: &mut SchemaSection, maker: &mut SchemaMaker) {
    for namespace in &mut schema.schemas {
        namespace.comment = "a comment".to_owned();
    }
    // One schema without a table, and the diagram's own by its name.
    for name in ["unused by the text", "public"] {
        let place = maker.below(schema.schemas.len() + 1);
        let namespace = Schema {
            id: maker.id(),
            name: name.to_owned(),
            comment: name.to_owned(),
        };
        schema.schemas.insert(place, namespace);
    }
    let public = schema.schemas.iter().find(|found| found.name == "public");
    let public_id = public.map(|found| found.id.clone());
    for table in &mut schema.tables {
        if table.schema_id.is_none() && maker.flag() {
            table.schema_id.clone_from(&public_id);
        }
        for column in &mut table.columns {
            if column.auto_increment {
                column.auto_increment = maker.flag();
                column.identity = Some(Identity {
                    seed: 100.0,
                    increment: 5.0,
                });
            }
            for name in ["low", "high"] {
                let check = Check {
                    id: maker.id(),
                    name: Some(format!("{name} {}", column.id)),
                    expression: "value > 0".to_owned(),
                };
                let place = maker.below(column.checks.len() + 1);
                column.checks.insert(place, check);
            }
        }
        for part in table.indexes.iter_mut().flat_map(|index| &mut index.parts) {
            if let IndexPart::Column { length, .. } = part {
                *length = maker.flag().then_some(12.0);
            }
        }
    }
    let group_ids: Vec<Id> = schema.groups.iter().map(|group| group.id.clone()).collect();
    for name in [None, Some("a note's name"), None] {
        let place = maker.below(schema.notes.len() + 1);
        let note = Note {
            id: maker.id(),
            name: name.map(str::to_owned),
            content: "text".to_owned(),
            color: "blue".to_owned(),
            font_size: FontSize::Xl,
            group_id: group_ids.get(maker.below(group_ids.len() + 1)).cloned(),
        };
        schema.notes.insert(place, note);
    }
}

fn schema_maker() -> SchemaMaker {
    SchemaMaker {
        random_state: 20_261_224,
        made_count: 0,
    }
}

// AC: CM-03.4
#[test]
fn an_unchanged_text_changes_nothing() {
    let mut maker = schema_maker();
    let documents = std::fs::read_dir(fixtures_folder().join("documents")).expect("the documents");
    for entry in documents {
        let path = entry.expect("a document").path();
        let text = std::fs::read_to_string(&path).expect("a UTF-8 document");
        // No id of the mapping's own may be left, so these are others.
        let mut schema = schema_in_json(&text.replace("\"dbml-", "\"old-"));
        add_details(&mut schema, &mut maker);
        let read = read_text_over(&write_dbml(&schema), &schema);
        assert_eq!(read, schema, "{}", path.display());
    }
    let every_field = every_field().schema;
    let read = read_over(&write_dbml(&every_field), &every_field, Dialect::Mysql);
    assert_eq!(read, every_field);
}

// AC: CM-03.4
#[test]
fn an_unchanged_text_of_a_random_schema_changes_nothing() {
    let mut maker = schema_maker();
    let every_branch = schema_in_json(include_str!("every-branch-schema.json"));
    for position in 0..500 {
        let schema = if position == 0 {
            every_branch.clone()
        } else {
            let mut schema = maker.schema();
            add_details(&mut schema, &mut maker);
            schema
        };
        // The first read leaves out what no text can hold, such as an empty alias.
        let first = read_over(&write_dbml(&schema), &schema, Dialect::Mysql);
        assert_eq!(
            as_dbml_can_say(first.clone()),
            as_dbml_can_say(schema.clone()),
            "schema {position}"
        );
        assert_eq!(first.notes, schema.notes, "schema {position}");
        let again = read_over(&write_dbml(&first), &first, Dialect::Mysql);
        assert_eq!(again, first, "schema {position}");
    }
}

/// Changes one thing in the schema, as a person can in its text.
fn change_at_random(schema: &mut SchemaSection, maker: &mut SchemaMaker) {
    let table_place = maker.below(schema.tables.len());
    let change = maker.below(8);
    let table = &mut schema.tables[table_place];
    let column_place = maker.below(table.columns.len());
    match change {
        0 => table.name = maker.name(),
        1 => table.columns[column_place].name = maker.name(),
        2 => {
            table.columns.remove(column_place);
            if table.columns.is_empty() {
                schema.tables.remove(table_place);
            }
        }
        3 => {
            let mut column = table.columns[column_place].clone();
            column.id = maker.id();
            column.name = maker.name();
            column.checks.clear();
            table.columns.insert(column_place, column);
        }
        4 => table.columns.swap(0, column_place),
        5 => {
            schema.tables.remove(table_place);
        }
        6 => schema.tables.swap(0, table_place),
        _ => {
            let place = maker.below(schema.groups.len() + 1);
            let group = Group {
                id: maker.id(),
                name: maker.name(),
                color: None,
                comment: String::new(),
            };
            schema.groups.insert(place, group);
            schema.enums.truncate(1);
        }
    }
}

// AC: CM-03.4
#[test]
fn random_changes_leave_every_id_whole() {
    let mut maker = schema_maker();
    for position in 0..1_000 {
        let mut previous = maker.schema();
        add_details(&mut previous, &mut maker);
        let mut changed = previous.clone();
        for _ in 0..=maker.below(3) {
            if !changed.tables.is_empty() {
                change_at_random(&mut changed, &mut maker);
            }
        }
        // `read_over` checks the ids and the references.
        let read = read_over(&write_dbml(&changed), &previous, Dialect::Mysql);
        // The names are all different, so a table or column with an old name is the old one.
        let known_tables: HashMap<&str, &Table> = previous
            .tables
            .iter()
            .map(|table| (table.name.as_str(), table))
            .collect();
        assert_eq!(read.tables.len(), changed.tables.len());
        for table in &read.tables {
            let Some(known) = known_tables.get(table.name.as_str()) else {
                continue;
            };
            assert_eq!(table.id, known.id, "schema {position}");
            let known_ids: HashMap<&str, &str> = column_ids(known).into_iter().collect();
            for (name, id) in column_ids(table) {
                if let Some(known_id) = known_ids.get(name) {
                    assert_eq!(id, *known_id, "{name} in schema {position}");
                }
            }
        }
    }
}

// AC: CM-03.4
#[test]
fn details_go_with_what_they_belong_to() {
    let mut previous = first_read(
        "Table t {\n  id int [increment]\n  name text\n  Indexes { (id, name) [name: 'i'] }\n}\n\
         TableGroup g { t }\nNote n { 'x' }\nNote note_2 { 'y' }",
    );
    let group_id = previous.groups[0].id.clone();
    previous.tables[0].columns[0].identity = Some(Identity {
        seed: 7.0,
        increment: 2.0,
    });
    if let IndexPart::Column { length, .. } = &mut previous.tables[0].indexes[0].parts[1] {
        *length = Some(9.0);
    }
    previous.notes[0].group_id = Some(group_id.clone());
    previous.notes[1].name = None;
    previous.notes[1].color = "pink".to_owned();

    let read = read_text_over(
        "Table t {\n  id int\n  name text\n  Indexes { (name) [name: 'i'] }\n}\n\
         Note note_2 { 'y' }\nNote n { 'x' }",
        &previous,
    );
    let table = &read.tables[0];
    assert_eq!(table.columns[0].identity, None);
    assert!(!table.columns[0].auto_increment);
    assert!(matches!(
        table.indexes[0].parts[..],
        [IndexPart::Column {
            length: Some(9.0),
            ..
        }]
    ));
    // At its new place the writer would call it `note_1`, so the text's name has to stay.
    assert_eq!(read.notes[0].name.as_deref(), Some("note_2"));
    assert_eq!(read.notes[0].id, previous.notes[1].id);
    assert_eq!(read.notes[0].color, "pink");
    // The group is gone.
    assert_eq!(read.notes[1].id, previous.notes[0].id);
    assert_eq!(read.notes[1].group_id, None);

    // A new type for a column that still counts.
    let read = read_text_over("Table t { id bigint [increment] }", &previous);
    let column = &read.tables[0].columns[0];
    assert!(matches!(&column.column_type, ColumnType::Named { name, .. } if name == "bigint"));
    assert_eq!(column.identity, previous.tables[0].columns[0].identity);
}

// AC: CO-07.5
#[test]
fn increment_in_the_text_of_sql_server_gives_and_takes_both_identity_fields() {
    let identity_of = |schema: &SchemaSection| {
        let column = &schema.tables[0].columns[0];
        let identity = column.identity.as_ref();
        let numbers = identity.map(|identity| (identity.seed, identity.increment));
        (column.auto_increment, numbers)
    };
    let sqlserver = Dialect::Sqlserver;
    let nothing = schema_of("");
    let counting_text = "Table t { id int [increment] }";
    let counting = read_over(counting_text, &nothing, sqlserver);
    assert_eq!(identity_of(&counting), (true, Some((1.0, 1.0))));
    for (dialect, text) in [
        (sqlserver, "Table t { id int }"),
        (Dialect::Mysql, counting_text),
    ] {
        let read = read_over(text, &nothing, dialect);
        assert_eq!(read.tables[0].columns[0].identity, None);
    }

    // The seed and increment stay with the column, whichever fields a file gave it.
    let seeded = Some(Identity {
        seed: 100.0,
        increment: 5.0,
    });
    for (auto_increment, identity) in [(true, seeded.clone()), (false, seeded), (true, None)] {
        let mut previous = counting.clone();
        previous.tables[0].columns[0].auto_increment = auto_increment;
        previous.tables[0].columns[0].identity = identity;
        let written = write_dbml(&previous);
        let same = read_over(&written, &previous, sqlserver);
        assert_eq!(identity_of(&same), identity_of(&previous), "{written}");
        let stopped = read_over("Table t { id int }", &previous, sqlserver);
        assert_eq!(identity_of(&stopped), (false, None));
        let started_again = read_over(counting_text, &stopped, sqlserver);
        assert_eq!(identity_of(&started_again), (true, Some((1.0, 1.0))));
    }
}
