//! Where a relationship is written, by the diagram's setting (CM-13).

use serde_json::{Value, json};

use super::super::mapping_tests::valid_fixtures;
use super::super::{write_dbml, write_dbml_as};
use super::tests::{BOTH_PLACES, Sheet, comments_in, shop};
use super::text_changes::replaced;
use super::{ReadText, differing_ids, edit_relationships_alone};
use crate::model::{CodeRelationships, Dialect};

const BLOG: &str = "\
Table users {
  id int [pk]
  name text
}

Table posts { // written by users
  id int [pk]
  user_id int [not null, note: 'The author'] // who
  editor_id int // may be none
  first_id int [ref: > posts.id]
}

// Links
Ref: posts.editor_id > users.id // checks it
";

fn blog(code_relationships: CodeRelationships) -> Sheet {
    let mut sheet = Sheet::new(BLOG, Dialect::Postgresql);
    sheet.diagram.settings.code_relationships = code_relationships;
    sheet
}

/// A relationship from a column of `posts` to one of `users`, with more fields.
fn add(sheet: &Sheet, column: &str, other_column: &str, more: Value) -> Value {
    let mut relationship = json!({
        "id": "added",
        "kind": "many_to_one",
        "from": { "table_id": sheet.table("posts"), "column_ids": [sheet.column("posts", column)] },
        "to": { "table_id": sheet.table("users"), "column_ids": [sheet.column("users", other_column)] },
    });
    let fields = relationship.as_object_mut().expect("an object");
    fields.extend(more.as_object().expect("the fields").clone());
    json!({ "op": "relationship.add", "relationship": relationship })
}

/// Changes the relationship the text has at `place`.
fn update(sheet: &Sheet, place: usize, set: Value) -> Value {
    let id = &sheet.schema().relationships[place].id;
    json!({ "op": "relationship.update", "id": id, "set": set })
}

/// Where the relationship of `posts.first_id`, which stands in its column, is in the schema.
fn place_in_column(sheet: &Sheet) -> usize {
    let column_id = sheet.column("posts", "first_id");
    let mut relationships = sheet.schema().relationships.iter();
    let place = relationships.position(|one| one.from.column_ids[0] == column_id);
    place.expect("the relationship")
}

// AC: CM-13.2
#[test]
fn a_new_relationship_goes_last_into_the_settings_of_its_column() {
    let mut sheet = blog(CodeRelationships::InColumn);
    let operation = add(&sheet, "user_id", "id", json!({}));
    sheet.expect(
        operation,
        &[(
            "note: 'The author']",
            "note: 'The author', ref: > users.id]",
        )],
    );
    // A column without settings gets its brackets, and one can have several.
    let mut sheet = blog(CodeRelationships::InColumn);
    let operation = add(&sheet, "editor_id", "name", json!({}));
    sheet.expect(
        operation,
        &[(
            "  editor_id int //",
            "  editor_id int [ref: > users.name] //",
        )],
    );
    let mut sheet = blog(CodeRelationships::InColumn);
    let operation = add(&sheet, "first_id", "id", json!({}));
    sheet.expect(
        operation,
        &[("ref: > posts.id]", "ref: > posts.id, ref: > users.id]")],
    );
    // The other choice is a `Ref`, as before.
    let mut sheet = blog(CodeRelationships::Separate);
    let operation = add(&sheet, "user_id", "id", json!({}));
    let link = "Ref: posts.editor_id > users.id // checks it\n";
    let with_new = format!("{link}Ref: posts.user_id > users.id\n");
    sheet.expect(operation, &[(link, &with_new)]);
}

// AC: CM-13.2
#[test]
fn every_kind_with_optional_sides_goes_into_the_column() {
    for (kind, sign) in [
        ("many_to_one", ">"),
        ("one_to_one", "-"),
        ("many_to_many", "<>"),
    ] {
        for (from_optional, to_optional) in
            [(false, false), (true, false), (false, true), (true, true)]
        {
            let mut sheet = blog(CodeRelationships::InColumn);
            let more = json!({
                "kind": kind,
                "from_optional": from_optional,
                "to_optional": to_optional,
            });
            let operation = add(&sheet, "user_id", "id", more);
            let mark = |is_optional: bool| if is_optional { "?" } else { "" };
            let (from, to) = (mark(from_optional), mark(to_optional));
            let new = format!("'The author', ref: {from}{sign}{to} users.id]");
            sheet.expect(operation, &[("'The author']", &new)]);
        }
    }
}

// AC: CM-13.2
#[test]
fn a_new_table_brings_its_relationships_in_its_columns() {
    let mut sheet = blog(CodeRelationships::InColumn);
    let before = sheet.schema().clone();
    let column = json!({ "name": "bigint", "params": [], "array_dims": 0 });
    let added = [
        json!({ "op": "table.add", "table": { "id": "likes", "name": "likes", "columns": [
            { "id": "like-post", "name": "post_id", "type": column },
        ] }, "position": { "x": 0, "y": 0 } }),
        json!({ "op": "relationship.add", "relationship": {
            "id": "added",
            "kind": "many_to_one",
            "from": { "table_id": "likes", "column_ids": ["like-post"] },
            "to": { "table_id": sheet.table("posts"), "column_ids": [sheet.column("posts", "id")] },
        } }),
    ];
    assert!(sheet.run(&added));
    let followed = sheet.follow(&before);
    assert_eq!(followed.rewritten_objects, 0);
    assert!(
        sheet.text.contains("ref: > posts.id]\n}\n\n// Links"),
        "{}",
        sheet.text
    );
    assert_eq!(sheet.text.matches("Ref").count(), 1, "{}", sheet.text);
}

// AC: CM-13.3
#[test]
fn what_a_column_cannot_say_stays_a_ref_in_both_choices() {
    for place in BOTH_PLACES {
        for (more, name, settings) in [
            (json!({ "name": "author" }), " author", ""),
            (json!({ "color": "#ff0000" }), "", " [color: #ff0000]"),
            (json!({ "comment": "Who" }), "", " [note: 'Who']"),
            (json!({ "on_delete": "cascade" }), "", " [delete: cascade]"),
            (
                json!({ "on_update": "set_null" }),
                "",
                " [update: set null]",
            ),
        ] {
            let mut sheet = blog(place);
            let operation = add(&sheet, "user_id", "id", more);
            let link = "Ref: posts.editor_id > users.id // checks it\n";
            let with_new = format!("{link}Ref{name}: posts.user_id > users.id{settings}\n");
            sheet.expect(operation, &[(link, &with_new)]);
        }
        // More than one column.
        let mut sheet = blog(place);
        let columns = |table: &str, names: [&str; 2]| {
            let ids = names.map(|name| sheet.column(table, name));
            json!({ "table_id": sheet.table(table), "column_ids": ids })
        };
        let ends = json!({
            "from": columns("posts", ["id", "user_id"]),
            "to": columns("users", ["id", "name"]),
        });
        let operation = add(&sheet, "user_id", "id", ends);
        let link = "Ref: posts.editor_id > users.id // checks it\n";
        let with_new = format!("{link}Ref: posts.(id, user_id) > users.(id, name)\n");
        sheet.expect(operation, &[(link, &with_new)]);
    }
}

// AC: CM-13.3
#[test]
fn one_in_a_column_moves_to_a_ref_when_it_gets_more_to_say() {
    for place in BOTH_PLACES {
        for (set, name, settings) in [
            (json!({ "name": "first" }), " first", ""),
            (json!({ "color": "#ff0000" }), "", " [color: #ff0000]"),
            (json!({ "comment": "Start" }), "", " [note: 'Start']"),
            (json!({ "on_delete": "cascade" }), "", " [delete: cascade]"),
            (
                json!({ "on_update": "restrict" }),
                "",
                " [update: restrict]",
            ),
        ] {
            let mut sheet = blog(place);
            let operation = update(&sheet, place_in_column(&sheet), set);
            let link = "Ref: posts.editor_id > users.id // checks it\n";
            let with_moved = format!("{link}Ref{name}: posts.first_id > posts.id{settings}\n");
            sheet.expect(
                operation,
                &[(" [ref: > posts.id]", ""), (link, &with_moved)],
            );
        }
    }
}

// AC: CM-13.5
#[test]
fn a_relationship_keeps_the_form_it_is_written_in() {
    for place in BOTH_PLACES {
        // The text has one of each, and a change of either leaves it where it is.
        let mut sheet = blog(place);
        let in_column = place_in_column(&sheet);
        let operation = update(&sheet, in_column, json!({ "kind": "one_to_one" }));
        sheet.expect(operation, &[("ref: > posts.id", "ref: - posts.id")]);
        let operation = update(&sheet, 1 - in_column, json!({ "kind": "one_to_one" }));
        sheet.expect(
            operation,
            &[("posts.editor_id > users.id", "posts.editor_id - users.id")],
        );
        // One that loses its action could stand in a column now, and stays a `Ref` all the same.
        for text in [
            "Ref: posts.user_id > users.id [delete: cascade]\n",
            "Ref [delete: cascade] {\n  posts.editor_id > users.id\n  posts.user_id > users.id\n}\n",
        ] {
            let text = BLOG.replace("Ref: posts.editor_id > users.id // checks it\n", text);
            let mut sheet = Sheet::new(&text, Dialect::Postgresql);
            sheet.diagram.settings.code_relationships = place;
            let before = sheet.schema().clone();
            let user_id = sheet.column("posts", "user_id");
            let mut relationships = before.relationships.iter();
            let changed = relationships.position(|one| one.from.column_ids[0] == user_id);
            let operation = update(
                &sheet,
                changed.expect("the relationship"),
                json!({ "on_delete": null }),
            );
            assert!(sheet.run(&[operation]));
            sheet.follow(&before);
            assert!(!sheet.text.contains("'The author', ref"), "{}", sheet.text);
            assert!(
                sheet.text.contains("posts.user_id > users.id\n"),
                "{}",
                sheet.text
            );
        }
    }
}

// AC: CM-13.2
#[test]
fn the_writer_puts_relationships_where_the_setting_says() {
    let sheet = blog(CodeRelationships::InColumn);
    let text = write_dbml_as(sheet.schema(), CodeRelationships::InColumn);
    assert!(!text.contains("Ref"), "{text}");
    assert!(
        text.contains("  editor_id int [null, ref: > users.id]\n"),
        "{text}"
    );
    assert!(
        text.contains("  first_id int [null, ref: > posts.id]\n"),
        "{text}"
    );
    let text = write_dbml_as(sheet.schema(), CodeRelationships::Separate);
    assert_eq!(text, write_dbml(sheet.schema()));
    assert!(
        !text.contains("ref:") && text.matches("Ref: ").count() == 2,
        "{text}"
    );
}

// AC: CM-13.4
#[test]
fn every_fixture_says_the_same_with_its_relationships_in_the_other_place() {
    let mut moved_count = 0;
    let texts = valid_fixtures().into_iter().chain([
        ("shop".to_owned(), shop()),
        ("shop of Windows".to_owned(), shop().replace('\n', "\r\n")),
    ]);
    for (name, text) in texts {
        let mut id_count = 0;
        let mut new_id = || {
            id_count += 1;
            format!("id-{id_count}")
        };
        let nothing = Sheet::new("", Dialect::Postgresql).diagram.schema;
        let mut read = ReadText::new(text, Dialect::Postgresql, &nothing, &mut new_id);
        if read.has_errors() || !read.has_every_place() {
            continue;
        }
        // There, back and there again.
        for place in [BOTH_PLACES[1], BOTH_PLACES[0], BOTH_PLACES[1]] {
            let edits = edit_relationships_alone(&read, place);
            moved_count += usize::from(!edits.is_empty());
            let text = replaced(&read.text, 0..read.text.len(), &edits);
            let moved = ReadText::new(text, Dialect::Postgresql, &read.schema, &mut new_id);
            let context = || format!("{name}, {place:?}\n{}\n=>\n{}", read.text, moved.text);
            assert!(!moved.has_errors(), "{:?} {}", moved.diagnostics, context());
            let differing = differing_ids(&moved.schema, &read.schema);
            assert!(differing.is_empty(), "{differing:?} {}", context());
            assert_eq!(comments_in(&moved.text), comments_in(&read.text));
            assert_eq!(moved.diagnostics.len(), read.diagnostics.len());
            assert!(edit_relationships_alone(&moved, place).is_empty());
            read = moved;
        }
    }
    assert!(moved_count > 30, "only {moved_count} texts changed");
}
