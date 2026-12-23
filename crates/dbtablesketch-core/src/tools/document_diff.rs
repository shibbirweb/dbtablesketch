//! `diff` (`09-core-interface.md`, Tools; VH-05.1): what was added, changed and removed between
//! two diagram files, by object id. Both files are read as `open` reads them, a newer app's file
//! too, and compared as JSON values: one table of the kinds of objects and one list of the fields
//! that are only looks, so a field added to the model is compared without a change here. It
//! needs no open document and leaves the one that is open as it is.

use serde_json::{Map, Value};

use crate::core::CoreEnvironment;
use crate::file_format::{read_document, write_document};
use crate::protocol::{CoreFailure, require_bytes};
use crate::session::CoreState;

/// Each list that holds objects with an id, and the kind of its objects, in the file's key order.
/// The same lists are looked for in every object: a table has columns, indexes and checks, and a
/// column has checks.
const OBJECT_LISTS: [(&str, &str); 8] = [
    ("enums", "enum"),
    ("tables", "table"),
    ("columns", "column"),
    ("indexes", "index"),
    ("checks", "check"),
    ("relationships", "relationship"),
    ("groups", "group"),
    ("notes", "note"),
];

/// The fields of the schema section that only change how an object looks. Positions, sizes,
/// routes, collapsed and locked are in the layout section, which is not compared at all.
const LAYOUT_FIELDS: [&str; 2] = ["color", "font_size"];

pub(super) fn diff_request(
    payload: &Map<String, Value>,
    _state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let older = document_json(payload, "base")?;
    let newer = document_json(payload, "other")?;
    let mut result = differences(&older["schema"], &newer["schema"]);
    // What the older file lost is what it would add to the newer one, in the older file's order.
    result["removed"] = differences(&newer["schema"], &older["schema"])["added"].take();
    Ok(result)
}

/// What `after` adds to `before` and what it changes.
fn differences(before: &Value, after: &Value) -> Value {
    let (mut added, mut changed) = (Vec::new(), Vec::new());
    compare_object_lists(before, after, &Value::Null, &mut added, &mut changed);
    let mut result = Value::Null;
    result["added"] = Value::Array(added);
    result["changed"] = Value::Array(changed);
    result
}

/// The document of a file in a payload, in the current format version, as JSON.
fn document_json(payload: &Map<String, Value>, side: &str) -> Result<Value, CoreFailure> {
    let bytes = require_bytes(payload, side, "diff needs base and other as ArrayBuffers")?;
    let text = write_document(&read_document(&bytes)?.diagram);
    Ok(serde_json::from_str(&text).unwrap_or_default())
}

/// Compares the object lists in `before` with those in `after` (each a schema section, a table or
/// a column) and says whether they differ in more than the order of their objects. `before` is
/// null for an object that was added, so everything in it was added too.
fn compare_object_lists(
    before: &Value,
    after: &Value,
    table_id: &Value,
    added: &mut Vec<Value>,
    changed: &mut Vec<Value>,
) -> bool {
    let mut is_different = false;
    for (list_name, kind) in OBJECT_LISTS {
        let objects_before = objects_of(&before[list_name]);
        let objects_after = objects_of(&after[list_name]);
        let positions_before = positions_by_id(objects_before);
        let mut kept_count = 0;
        for object in objects_after {
            let id = &object["id"];
            let mut entry = json_object(&[
                ("kind", &Value::from(kind)),
                ("id", id),
                ("name", &object["name"]),
            ]);
            if !table_id.is_null() {
                entry["table_id"] = table_id.clone();
            }
            let inner_table_id = if kind == "table" { id } else { table_id };
            let Some(position) = positions_before.get(id_of(object)) else {
                is_different = true;
                added.push(entry);
                compare_object_lists(&Value::Null, object, inner_table_id, added, changed);
                continue;
            };
            let object_before = &objects_before[position.as_u64().unwrap_or(0) as usize];
            kept_count += 1;
            // The object goes before what is in it, once it is known whether that changed.
            let entry_position = changed.len();
            let has_inner_difference =
                compare_object_lists(object_before, object, inner_table_id, added, changed);
            let mut changes = Vec::new();
            if let Value::Object(fields) = object {
                for (field, value) in fields {
                    add_change(&mut changes, field, &object_before[field.as_str()], value);
                }
            }
            if kind == "table" {
                // Only a table's columns have an order that means something.
                let (columns_before, columns) = (&object_before["columns"], &object["columns"]);
                let order_before = shared_ids(columns_before, columns);
                let order_after = shared_ids(columns, columns_before);
                add_change(&mut changes, "column_order", &order_before, &order_after);
            }
            if has_inner_difference || !changes.is_empty() {
                is_different = true;
                entry["changes"] = Value::Array(changes);
                changed.insert(entry_position, entry);
            }
        }
        is_different |= kept_count < objects_before.len();
    }
    is_different
}

/// Adds the change of one field when its two values differ, unless it is only looks or a list
/// whose objects are compared one by one.
fn add_change(changes: &mut Vec<Value>, field: &str, before: &Value, after: &Value) {
    if before != after
        && !LAYOUT_FIELDS.contains(&field)
        && !OBJECT_LISTS
            .iter()
            .any(|(list_name, _)| *list_name == field)
    {
        changes.push(json_object(&[
            ("field", &Value::from(field)),
            ("before", before),
            ("after", after),
        ]));
    }
}

/// An object with copies of these values: much less code than `json!` gives, and `core.wasm` has
/// little room (`performance-budgets.json`).
fn json_object(fields: &[(&str, &Value)]) -> Value {
    let mut object = Map::new();
    for (field, value) in fields {
        object.insert((*field).to_owned(), (*value).clone());
    }
    Value::Object(object)
}

/// The objects of a list; none when there is no such list.
fn objects_of(list: &Value) -> &[Value] {
    list.as_array().map_or(&[], Vec::as_slice)
}

fn id_of(object: &Value) -> &str {
    object["id"].as_str().unwrap_or_default()
}

/// Where each object stands in its list, by id.
fn positions_by_id(objects: &[Value]) -> Map<String, Value> {
    let mut positions = Map::new();
    for (position, object) in objects.iter().enumerate() {
        positions.insert(id_of(object).to_owned(), Value::from(position));
    }
    positions
}

/// The ids of the objects in a list that the other list has too, in this list's order.
fn shared_ids(objects: &Value, others: &Value) -> Value {
    let other_positions = positions_by_id(objects_of(others));
    let mut ids = Vec::new();
    for object in objects_of(objects) {
        if other_positions.contains_key(id_of(object)) {
            ids.push(object["id"].clone());
        }
    }
    Value::Array(ids)
}
