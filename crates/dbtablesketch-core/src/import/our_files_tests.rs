//! Importing our own files into a diagram that has objects (IM-11). The cases are shared
//! (`packages/core-protocol/fixtures/import-our-files/cases.json`) with the TypeScript core's test
//! (`import/our-files.test.ts`), which describes the file and writes what is expected.

use std::collections::{BTreeSet, HashMap};
use std::fs;
use std::path::PathBuf;

use serde_json::{Value, json};

use super::links_to_diagram_tests::Canvas;
use crate::column_type_text::column_type_text;
use crate::model::{ColumnDefault, ColumnType, Diagram, Id, IndexPart, RelationshipEnd};

const OUR_FILES_CASES: &str =
    include_str!("../../../../packages/core-protocol/fixtures/import-our-files/cases.json");

fn shared_cases() -> Value {
    serde_json::from_str(OUR_FILES_CASES).expect("the shared cases")
}

fn diagram_files() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../packages/file-format/fixtures")
}

fn file_text(name: &str) -> String {
    fs::read_to_string(diagram_files().join(name)).expect("a diagram file fixture")
}

/// The files of a fixture folder as `<folder>/<file>`, sorted.
fn files_in(folder: &str) -> Vec<String> {
    let entries = fs::read_dir(diagram_files().join(folder)).expect("a fixture folder");
    let mut names: Vec<String> = entries
        .map(|entry| entry.expect("a file").file_name())
        .map(|name| format!("{folder}/{}", name.to_string_lossy()))
        .collect();
    names.sort();
    names
}

/// A diagram file fixture, with the values at some JSON pointers replaced.
fn document_from(source: &Value) -> Value {
    let name = source["file"].as_str().expect("a file name");
    let mut document: Value = serde_json::from_str(&file_text(name)).expect("a diagram file");
    for (pointer, value) in source["set"].as_object().expect("the values to set") {
        *document.pointer_mut(pointer).expect("a known place") = value.clone();
    }
    document
}

fn parse_payload(file_text: &str) -> Value {
    json!({ "bytes": { "$bytes": file_text.as_bytes() }, "format": "dbtablesketch" })
}

/// The object with this id; a reference that leads nowhere fails.
fn with_id<'list, Object>(
    objects: &'list [Object],
    id: &str,
    id_of: impl Fn(&Object) -> &Id,
) -> &'list Object {
    objects
        .iter()
        .find(|object| id_of(object) == id)
        .unwrap_or_else(|| panic!("nothing has the id {id}"))
}

fn joined_numbers(numbers: &[f64]) -> String {
    let texts: Vec<String> = numbers.iter().map(f64::to_string).collect();
    texts.join(",")
}

/// Every object in words, names in place of ids (`describeObjects`).
fn described_objects(diagram: &Diagram) -> Vec<String> {
    let (schema, layout) = (&diagram.schema, &diagram.layout);
    let schema_prefix = |schema_id: Option<&Id>| {
        schema_id.map_or(String::new(), |id| {
            format!("{}.", with_id(&schema.schemas, id, |found| &found.id).name)
        })
    };
    let in_group = |group_id: Option<&Id>| {
        group_id.map_or(String::new(), |id| {
            format!(
                " in {}",
                with_id(&schema.groups, id, |found| &found.id).name
            )
        })
    };
    let end_text = |end: &RelationshipEnd| {
        let table = with_id(&schema.tables, &end.table_id, |table| &table.id);
        let column_names: Vec<&str> = end
            .column_ids
            .iter()
            .map(|id| {
                with_id(&table.columns, id, |column| &column.id)
                    .name
                    .as_str()
            })
            .collect();
        format!("{}({})", table.name, column_names.join(", "))
    };
    let enum_names: HashMap<Id, String> = schema
        .enums
        .iter()
        .map(|named_enum| (named_enum.id.clone(), named_enum.name.clone()))
        .collect();
    let mut lines = Vec::new();
    for namespace in &schema.schemas {
        lines.push(format!("schema {}", namespace.name));
    }
    for named_enum in &schema.enums {
        let values: Vec<&str> = named_enum
            .values
            .iter()
            .map(|value| value.name.as_str())
            .collect();
        lines.push(format!(
            "enum {}{}: {} ({})",
            schema_prefix(named_enum.schema_id.as_ref()),
            named_enum.name,
            values.join(", "),
            named_enum.comment
        ));
    }
    for group in &schema.groups {
        let place = &layout.groups[&group.id];
        let color = group.color.as_deref().unwrap_or("null");
        lines.push(format!(
            "group {} {color} at {},{}",
            group.name, place.x, place.y
        ));
    }
    for table in &schema.tables {
        let place = &layout.tables[&table.id];
        let column_name = |id: &Id| {
            with_id(&table.columns, id, |column| &column.id)
                .name
                .clone()
        };
        lines.push(format!(
            "table {}{}{} at {},{}",
            schema_prefix(table.schema_id.as_ref()),
            table.name,
            in_group(table.group_id.as_ref()),
            place.x,
            place.y
        ));
        for column in &table.columns {
            if let ColumnType::NamedEnum { enum_id, .. } = &column.column_type {
                with_id(&schema.enums, enum_id, |found| &found.id);
            }
            let type_text = column_type_text(&column.column_type, &enum_names);
            let mut line = format!("  {} {type_text}", column.name);
            match &column.default {
                Some(ColumnDefault::Expression { value }) => {
                    line.push_str(&format!(" default {value}"));
                }
                Some(ColumnDefault::String { value }) => {
                    line.push_str(&format!(" default the text {value}"));
                }
                _ => {}
            }
            for check in &column.checks {
                line.push_str(&format!(" check {}", check.expression));
            }
            lines.push(line);
        }
        for index in &table.indexes {
            let parts: Vec<String> = index
                .parts
                .iter()
                .map(|part| match part {
                    IndexPart::Column { column_id, .. } => column_name(column_id),
                    IndexPart::Expression { expression, .. } => expression.clone(),
                })
                .collect();
            lines.push(format!("  index ({})", parts.join(", ")));
        }
        if let Some(records) = &table.records {
            let columns: Vec<String> = records.columns.iter().map(column_name).collect();
            let row_count = records.rows.len();
            lines.push(format!(
                "  records ({}): {row_count} rows",
                columns.join(", ")
            ));
        }
    }
    for relationship in &schema.relationships {
        let line = layout.relationships.get(&relationship.id);
        let route = line.and_then(|line| line.route.as_ref());
        let bend = line.and_then(|line| line.bend.as_ref());
        lines.push(format!(
            "relationship {} > {}{}{}",
            end_text(&relationship.from),
            end_text(&relationship.to),
            route.map_or(String::new(), |route| format!(
                " route {} {}",
                joined_numbers(&route.vertical_xs),
                joined_numbers(&route.horizontal_ys)
            )),
            bend.map_or(String::new(), |bend| format!(
                " bend {},{}",
                bend.dx, bend.dy
            ))
        ));
    }
    for note in &schema.notes {
        let place = &layout.notes[&note.id];
        lines.push(format!(
            "note {}{} at {},{}",
            note.name.as_deref().unwrap_or("without a name"),
            in_group(note.group_id.as_ref()),
            place.x,
            place.y
        ));
    }
    lines
}

/// Every object id of a schema: the `id` fields, wherever they are.
fn object_ids_of(value: &Value) -> Vec<String> {
    match value {
        Value::Array(items) => items.iter().flat_map(object_ids_of).collect(),
        Value::Object(fields) => {
            let own_id = fields.get("id").and_then(Value::as_str).map(str::to_string);
            own_id
                .into_iter()
                .chain(fields.values().flat_map(object_ids_of))
                .collect()
        }
        _ => Vec::new(),
    }
}

/// The canvas, the file and the diagram after a case.
struct ImportedCase {
    canvas: Diagram,
    file: Diagram,
    diagram: Diagram,
}

/// Runs a case: the reading and the objects after; then undo and redo.
fn run_case(import_case: &Value) -> ImportedCase {
    let title = &import_case["title"];
    let mut session = Canvas::open(&document_from(&import_case["canvas"]).to_string());
    let canvas = session.diagram();
    let file = document_from(&import_case["import"]);
    let parsed = session.call("import.parse", parse_payload(&file.to_string()));
    if let Some(operations) = import_case.get("between") {
        session.call(
            "apply",
            json!({ "label": "Edit", "merge_key": null, "ops": operations }),
        );
    }
    let before = session.content();
    let diagram_before = session.diagram();
    session.apply_import(&parsed, &import_case["on_conflict"]);
    let diagram = session.diagram();
    let reading = json!({
        "dialect": parsed["dialect"],
        "warnings": parsed["warnings"],
        "conflicts": parsed["conflicts"],
        "conflicting_groups": parsed["conflicting_groups"],
        "conflicting_enums": parsed["conflicting_enums"],
        "objects": described_objects(&diagram),
    });
    assert_eq!(reading, import_case["expected"], "{title}");
    // The file's name, dialect and settings are never applied (IM-11.4).
    assert_eq!(diagram.name, diagram_before.name, "{title}");
    assert_eq!(diagram.dialect, diagram_before.dialect, "{title}");
    assert_eq!(diagram.settings, diagram_before.settings, "{title}");
    let imported = session.content();
    session.call("undo", json!({}));
    assert_eq!(session.content(), before, "undo: {title}");
    session.call("redo", json!({}));
    assert_eq!(session.content(), imported, "redo: {title}");
    ImportedCase {
        canvas,
        file: serde_json::from_value(file).expect("the file's diagram"),
        diagram,
    }
}

fn run_cases(criterion: &str) {
    let every_case = shared_cases();
    let cases = every_case["cases"][criterion].as_array().expect("cases");
    assert!(!cases.is_empty());
    for import_case in cases {
        run_case(import_case);
    }
}

// AC: IM-11.1
#[test]
fn every_object_comes_with_a_new_id_and_every_reference_leads_to_an_object() {
    run_cases("IM-11.1");
    let imported = run_case(&shared_cases()["cases"]["IM-11.1"][0]);
    let canvas_ids = object_ids_of(&json!(imported.canvas.schema));
    let file_ids = object_ids_of(&json!(imported.file.schema));
    let ids = object_ids_of(&json!(imported.diagram.schema));
    // The schema is joined; everything else is added.
    let added_count = file_ids.len() - imported.file.schema.schemas.len();
    assert_eq!(ids.len(), canvas_ids.len() + added_count);
    assert_eq!(ids.iter().collect::<BTreeSet<_>>().len(), ids.len());
}

// AC: IM-11.2
#[test]
fn keep_both_renames_clashing_groups_and_enums_and_override_replaces_the_existing_ones() {
    run_cases("IM-11.2");
    let imported = run_case(&shared_cases()["cases"]["IM-11.2"][1]);
    // The overridden enum is still the canvas's own.
    assert_eq!(
        imported.diagram.schema.enums[0].id,
        imported.canvas.schema.enums[0].id
    );
}

// AC: IM-11.2
#[test]
fn sql_goes_on_joining_an_enum_with_the_same_name() {
    let mut session = Canvas::open(&file_text("valid/every-field.dbts.json"));
    let sql = "CREATE TYPE core.order_status AS ENUM ('a'); CREATE TABLE parcels (id int);";
    let parsed = session.call(
        "import.parse",
        json!({ "bytes": { "$bytes": sql.as_bytes() }, "format": "sql", "dialect": "postgresql" }),
    );
    assert_eq!(parsed["conflicting_groups"], json!([]));
    assert_eq!(parsed["conflicting_enums"], json!([]));
    session.apply_import(&parsed, &json!("override"));
    let enums = session.diagram().schema.enums;
    assert_eq!(enums.len(), 1);
    assert_eq!(enums[0].values.len(), 2);
}

/// The x and y of every table, group and note, then of every run of a hand-shaped line, of the
/// objects after the first `skipped` ones.
fn places_of(diagram: &Diagram, skipped: Option<&Diagram>) -> (Vec<f64>, Vec<f64>) {
    let (schema, layout) = (&diagram.schema, &diagram.layout);
    let count_of = |count: fn(&Diagram) -> usize| skipped.map_or(0, count);
    let tables = schema
        .tables
        .iter()
        .skip(count_of(|d| d.schema.tables.len()));
    let groups = schema
        .groups
        .iter()
        .skip(count_of(|d| d.schema.groups.len()));
    let notes = schema.notes.iter().skip(count_of(|d| d.schema.notes.len()));
    let relationships = schema
        .relationships
        .iter()
        .skip(count_of(|d| d.schema.relationships.len()));
    let (mut xs, mut ys): (Vec<f64>, Vec<f64>) = tables
        .map(|table| &layout.tables[&table.id])
        .map(|place| (place.x, place.y))
        .chain(
            groups
                .map(|group| &layout.groups[&group.id])
                .map(|place| (place.x, place.y)),
        )
        .chain(
            notes
                .map(|note| &layout.notes[&note.id])
                .map(|place| (place.x, place.y)),
        )
        .unzip();
    for relationship in relationships {
        let line = layout.relationships.get(&relationship.id);
        if let Some(route) = line.and_then(|line| line.route.as_ref()) {
            xs.extend(&route.vertical_xs);
            ys.extend(&route.horizontal_ys);
        }
    }
    (xs, ys)
}

// AC: IM-11.3
#[test]
fn every_table_group_note_and_line_waypoint_moves_by_one_offset() {
    let imported = run_case(&shared_cases()["cases"]["IM-11.1"][0]);
    let (file_xs, file_ys) = places_of(&imported.file, None);
    let (xs, ys) = places_of(&imported.diagram, Some(&imported.canvas));
    // 4 tables, 1 group and 2 notes, then the route's 2 vertical runs and 1 horizontal one.
    assert_eq!((file_xs.len(), file_ys.len()), (9, 8));
    assert_eq!((xs.len(), ys.len()), (9, 8));
    let x_offset = xs[0] - file_xs[0];
    let y_offset = ys[0] - file_ys[0];
    assert!(x_offset > 0.0);
    let moved = |places: &[f64], offset: f64| -> Vec<f64> {
        places.iter().map(|place| place + offset).collect()
    };
    assert_eq!(xs, moved(&file_xs, x_offset));
    assert_eq!(ys, moved(&file_ys, y_offset));
}

// AC: IM-11.4
#[test]
fn a_file_in_another_dialect_has_its_types_converted_with_each_inexact_one_in_the_log() {
    run_cases("IM-11.4");
}

// AC: IM-11.5
#[test]
fn a_file_of_every_older_version_imports_after_its_upgrade() {
    let imported_objects = |file: &str| {
        let mut session = Canvas::open(&file_text("valid/every-field.dbts.json"));
        let parsed = session.call("import.parse", parse_payload(&file_text(file)));
        session.apply_import(&parsed, &json!("keep_both"));
        (
            described_objects(&session.diagram()),
            parsed["warnings"].clone(),
        )
    };
    let (current_objects, current_warnings) = imported_objects("valid/blog.dbts.json");
    assert_eq!(current_warnings, json!([]));
    // Version 0 never shipped: only the format's own tests have an upgrade step for it.
    let older_files = files_in("upgrade");
    assert_eq!(older_files.len(), 6);
    for (version, file) in older_files.iter().enumerate().skip(1) {
        let (objects, warnings) = imported_objects(file);
        assert_eq!(objects, current_objects, "{file}");
        assert_eq!(warnings.as_array().expect("warnings").len(), 1, "{file}");
        let message = warnings[0]["message"].as_str().expect("a message");
        let upgraded = format!("was saved in file format version {version}; it was upgraded");
        assert!(message.contains(&upgraded), "{file}: {message}");
    }
}

// AC: IM-11.5
#[test]
fn a_newer_file_is_refused_naming_both_versions_and_an_invalid_one_with_its_first_problem() {
    let mut session = Canvas::open(&file_text("valid/blog.dbts.json"));
    let mut refused = serde_json::Map::new();
    for (folder, code) in [("invalid", "parse_error"), ("newer", "unsupported")] {
        for file in files_in(folder) {
            let response = session.respond("import.parse", parse_payload(&file_text(&file)));
            assert_eq!(response["error"]["code"], json!(code), "{file}: {response}");
            refused.insert(file, response["error"]["message"].clone());
        }
    }
    assert_eq!(Value::Object(refused), shared_cases()["refused_files"]);
}
