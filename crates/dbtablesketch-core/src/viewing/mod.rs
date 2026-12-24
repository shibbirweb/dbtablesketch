//! Viewing requests (`09-core-interface.md`, Viewing; `requests/viewing-requests.ts` in the
//! TypeScript core): the light index, the viewport subscription, one object's full detail, the
//! named enums, the schemas, render data without culling, the view options that change drawn sizes and
//! search. Ported with the same checks, error codes and messages.

mod search_request;
#[cfg(test)]
mod tests;
mod viewport;

use std::collections::{HashMap, HashSet};

use serde::Serialize;
use serde_json::{Map, Value, json};

use crate::core::{CoreEnvironment, RequestHandler};
use crate::document_lookup::{ObjectKind, collect_object_ids};
use crate::geometry::{IndexEntries, IndexEntry};
use crate::model::{ColumnType, Diagram, Table};
use crate::protocol::{CoreFailure, ErrorCode, javascript_text};
use crate::rendering::{DETAILS, Detail, RenderContext, every_object_id, render_objects};
use crate::schema_names::{default_schema_name, is_default_schema_name};
use crate::session::CoreState;

use search_request::search_request;
pub use viewport::require_rect;
use viewport::viewport_set_request;

/// The viewing requests by name, for the core's request registry.
pub const VIEWING_REQUESTS: [(&str, RequestHandler); 8] = [
    ("index.get", index_get_request),
    ("viewport.set", viewport_set_request),
    ("view.set", view_set_request),
    ("object.get", object_get_request),
    ("enums.get", enums_get_request),
    ("schemas.get", schemas_get_request),
    ("render.get", render_get_request),
    ("search", search_request),
];

/// A value as JSON, for results built from typed data.
fn json_value(value: &impl Serialize) -> Value {
    serde_json::to_value(value).unwrap_or(Value::Null)
}

/// The level of detail a payload names; fails with `invalid_request` for any other value.
pub fn require_detail(value: Option<&Value>) -> Result<Detail, CoreFailure> {
    value
        .filter(|value| value.is_string())
        .and_then(|value| serde_json::from_value(value.clone()).ok())
        .ok_or_else(|| {
            CoreFailure::new(
                ErrorCode::InvalidRequest,
                format!("detail must be one of {}", DETAILS.join(", ")),
            )
        })
}

fn index_get_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = &state.require_document()?.diagram;
    let index_entries = IndexEntries::new(document, state.view);
    let entries: Vec<IndexEntry> = every_object_id(document)
        .into_iter()
        .filter_map(|id| index_entries.entry_for(id))
        .collect();
    Ok(json!({ "entries": entries }))
}

fn view_set_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let Some(show_comments) = payload.get("show_comments").and_then(Value::as_bool) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "view.set needs show_comments, true or false",
        ));
    };
    state.view.show_comments = show_comments;
    Ok(json!({}))
}

fn object_get_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = &state.require_document()?.diagram;
    let id_value = payload.get("id");
    let id = id_value.and_then(Value::as_str).unwrap_or_default();
    let kind = id_value
        .filter(|value| value.is_string())
        .and_then(|_| collect_object_ids(document).get(id).copied());
    let schema = &document.schema;
    let object = match kind {
        Some(ObjectKind::Table) => schema
            .tables
            .iter()
            .find(|table| table.id == id)
            .map(|table| json!({ "kind": "table", "table": table })),
        Some(ObjectKind::Relationship) => schema
            .relationships
            .iter()
            .find(|relationship| relationship.id == id)
            .map(|relationship| json!({ "kind": "relationship", "relationship": relationship })),
        Some(ObjectKind::Group) => schema
            .groups
            .iter()
            .find(|group| group.id == id)
            .map(|group| json!({ "kind": "group", "group": group })),
        Some(ObjectKind::Note) => schema
            .notes
            .iter()
            .find(|note| note.id == id)
            .map(|note| json!({ "kind": "note", "note": note })),
        _ => None,
    };
    let Some(object) = object else {
        let mut details = Map::new();
        if let Some(id_value) = id_value {
            details.insert("id".to_string(), id_value.clone());
        }
        return Err(CoreFailure::with_details(
            ErrorCode::NotFound,
            format!(
                "No table, relationship, group or note has id {}",
                javascript_text(id_value)
            ),
            details,
        ));
    };
    Ok(json!({ "object": object }))
}

fn enums_get_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = &state.require_document()?.diagram;
    let mut column_counts: HashMap<&str, usize> = HashMap::new();
    for column in document
        .schema
        .tables
        .iter()
        .flat_map(|table| &table.columns)
    {
        if let ColumnType::NamedEnum { enum_id, .. } = &column.column_type {
            *column_counts.entry(enum_id.as_str()).or_default() += 1;
        }
    }
    let enums: Vec<Value> = document
        .schema
        .enums
        .iter()
        .map(|named_enum| {
            let mut detail = json_value(named_enum);
            if let Value::Object(fields) = &mut detail {
                let column_count = column_counts
                    .get(named_enum.id.as_str())
                    .copied()
                    .unwrap_or_default();
                fields.insert("column_count".to_string(), json!(column_count));
            }
            detail
        })
        .collect();
    Ok(json!({ "enums": enums }))
}

fn schemas_get_request(
    _payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = &state.require_document()?.diagram;
    let tables = &document.schema.tables;
    let schemas: Vec<Value> = document
        .schema
        .schemas
        .iter()
        .filter(|namespace| !is_default_schema_name(document.dialect, &namespace.name))
        .map(|namespace| {
            let mut detail = json_value(namespace);
            if let Value::Object(fields) = &mut detail {
                let is_in_schema =
                    |table: &&Table| table.schema_id.as_deref() == Some(namespace.id.as_str());
                let table_count = tables.iter().filter(is_in_schema).count();
                fields.insert("table_count".to_string(), json!(table_count));
            }
            detail
        })
        .collect();
    let default_name = default_schema_name(document.dialect);
    Ok(json!({ "default_name": default_name, "schemas": schemas }))
}

/// The objects a `render.get` scope names: every group, table and note for `"all"`, or the listed
/// ids, each of which must exist (`not_found` names the first that does not).
fn scope_object_ids<'document>(
    document: &'document Diagram,
    scope: Option<&'document Value>,
) -> Result<HashSet<&'document str>, CoreFailure> {
    if scope.and_then(Value::as_str) == Some("all") {
        return Ok(every_object_id(document)
            .into_iter()
            .map(String::as_str)
            .collect());
    }
    let Some(ids) = scope
        .and_then(Value::as_object)
        .and_then(|scope| scope.get("ids"))
        .and_then(Value::as_array)
    else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            r#"scope must be "all" or { ids }"#,
        ));
    };
    let known = collect_object_ids(document);
    let mut object_ids = HashSet::new();
    for id in ids {
        let Some(known_id) = id.as_str().filter(|id| known.contains_key(id)) else {
            return Err(CoreFailure::with_details(
                ErrorCode::NotFound,
                format!("Object {} does not exist", javascript_text(Some(id))),
                Map::from_iter([("id".to_string(), id.clone())]),
            ));
        };
        object_ids.insert(known_id);
    }
    Ok(object_ids)
}

fn render_get_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = &state.require_document()?.diagram;
    let detail = require_detail(payload.get("detail"))?;
    let object_ids = scope_object_ids(document, payload.get("scope"))?;
    let context = RenderContext::new(document, state.view);
    let render = render_objects(&context, &object_ids, detail, false);
    Ok(json!({ "render": render }))
}
