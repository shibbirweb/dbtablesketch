//! Import requests: `import.parse`, `import.apply` and `import.discard` (`09-core-interface.md`,
//! Import; `import-requests.ts`). Parsing changes nothing: the parsed objects wait by import id
//! until they are applied or discarded. Applying adds them through `objects.paste` as one undo
//! step (IM-03.3), with Keep both (clashing imported tables get `_copy` names) or Override
//! existing (the clashing tables are deleted first in the same step); nothing outside the import
//! is removed (IM-03.2).

use std::collections::HashSet;

use serde::Serialize;
use serde_json::{Map, Value, json};

use super::links_to_diagram::links_to_diagram;
use super::parse_import::sort_warnings;
use super::{
    FIRST_IMPORT_POSITION, ImportWarning, ParsedImport, check_import_request, start_import_parse,
};
use crate::clipboard::{ClipboardLayout, ClipboardPayload, ClipboardSchema};
use crate::core::{CoreEnvironment, RequestHandler};
use crate::editing::apply_as_one_step_with_paste;
use crate::geometry::{ViewOptions, index_entry_for};
use crate::model::{Diagram, Id, Schema, SchemaSection, Table};
use crate::operations::require_position;
use crate::protocol::{CoreFailure, ErrorCode, javascript_text};
use crate::session::CoreState;
use crate::validation::name_key;

/// The import requests by name, for the core's request registry.
pub const IMPORT_REQUESTS: [(&str, RequestHandler); 3] = [
    ("import.parse", import_parse_request),
    ("import.apply", import_apply_request),
    ("import.discard", import_discard_request),
];

/// The space between the existing objects and an imported block (IM-05.6).
const IMPORT_GAP: f64 = 80.0;

/// A table's `schema.table` name key, the way table name clashes are found.
fn table_name_key(table: &Table, schemas: &[Schema]) -> String {
    let schema_name = table
        .schema_id
        .as_deref()
        .and_then(|schema_id| schemas.iter().find(|namespace| namespace.id == schema_id))
        .map_or("", |namespace| namespace.name.as_str());
    format!("{}.{}", name_key(schema_name), name_key(&table.name))
}

/// Each table's name key with its name, in table order. A key that comes twice keeps its first
/// place and its last name, as a JavaScript `Map` does.
fn qualified_table_names(schema: &SchemaSection) -> Vec<(String, String)> {
    let mut names: Vec<(String, String)> = Vec::new();
    for table in &schema.tables {
        let key = table_name_key(table, &schema.schemas);
        match names.iter_mut().find(|(existing, _)| *existing == key) {
            Some(entry) => entry.1.clone_from(&table.name),
            None => names.push((key, table.name.clone())),
        }
    }
    names
}

/// Imported table names that already exist in the diagram (IM-03.1).
fn conflicts_of(document: &Diagram, parsed: &ParsedImport) -> Vec<String> {
    let existing: HashSet<String> = document
        .schema
        .tables
        .iter()
        .map(|table| table_name_key(table, &document.schema.schemas))
        .collect();
    qualified_table_names(&parsed.schema)
        .into_iter()
        .filter(|(key, _)| existing.contains(key))
        .map(|(_, table_name)| table_name)
        .collect()
}

/// Ids of the diagram's tables whose names the import takes over (Override existing).
fn overridden_table_ids(document: &Diagram, parsed: &ParsedImport) -> Vec<Id> {
    let imported: HashSet<String> = parsed
        .schema
        .tables
        .iter()
        .map(|table| table_name_key(table, &parsed.schema.schemas))
        .collect();
    document
        .schema
        .tables
        .iter()
        .filter(|table| imported.contains(&table_name_key(table, &document.schema.schemas)))
        .map(|table| table.id.clone())
        .collect()
}

/// Where an import goes when the UI gives no position (IM-05.6): one block to the right of
/// everything on the canvas, level with its top; in an empty diagram, near the top left.
fn position_beside(document: &Diagram, leave_out: &HashSet<&str>) -> (f64, f64) {
    let schema = &document.schema;
    let ids = schema
        .tables
        .iter()
        .map(|table| &table.id)
        .chain(schema.groups.iter().map(|group| &group.id))
        .chain(schema.notes.iter().map(|note| &note.id));
    let entries: Vec<_> = ids
        .filter(|id| !leave_out.contains(id.as_str()))
        .filter_map(|id| index_entry_for(document, id, ViewOptions::default()))
        .collect();
    if entries.is_empty() {
        return FIRST_IMPORT_POSITION;
    }
    let right = entries
        .iter()
        .map(|entry| entry.x + entry.w)
        .fold(f64::NEG_INFINITY, f64::max);
    let top = entries
        .iter()
        .map(|entry| entry.y)
        .fold(f64::INFINITY, f64::min);
    (right + IMPORT_GAP, top)
}

/// The `objects.paste` operation that adds the parsed objects with their top left at `position`.
/// `import.apply` records it in the history, so a redo pastes the same objects from its text;
/// the apply itself and `open` of an imported format paste the typed objects (`prepared_paste`).
pub fn paste_operation(parsed: &ParsedImport, (x, y): (f64, f64)) -> Value {
    json!({
        "op": "objects.paste",
        "json": parsed.clipboard_text(),
        "position": { "x": x, "y": y },
    })
}

/// The parsed import as the payload `objects.paste` would read from its clipboard text, with the
/// tables kept typed (`ClipboardPayload::typed_tables`): a large import's tables are not written
/// to text, read back and checked field by field.
pub(super) fn prepared_paste(parsed: &ParsedImport) -> Result<ClipboardPayload, CoreFailure> {
    fn json_list<Object: Serialize>(objects: &[Object]) -> Result<Vec<Value>, CoreFailure> {
        objects
            .iter()
            .map(serde_json::to_value)
            .collect::<Result<_, _>>()
            .map_err(|error| {
                CoreFailure::new(
                    ErrorCode::Internal,
                    format!("The parsed import could not be pasted: {error}"),
                )
            })
    }
    let schema = &parsed.schema;
    let layout = &parsed.layout;
    Ok(ClipboardPayload {
        schema: ClipboardSchema {
            schemas: json_list(&schema.schemas)?,
            enums: json_list(&schema.enums)?,
            tables: Vec::new(),
            relationships: json_list(&schema.relationships)?,
            groups: json_list(&schema.groups)?,
            notes: json_list(&schema.notes)?,
        },
        layout: ClipboardLayout {
            tables: layout.tables.clone(),
            groups: layout.groups.clone(),
            notes: layout.notes.clone(),
            relationships: layout.relationships.clone(),
        },
        typed_tables: schema.tables.clone(),
    })
}

/// The parsed import an `import_id` names; anything else fails with `not_found`.
fn require_import<'state>(
    state: &'state CoreState,
    import_id: Option<&Value>,
) -> Result<&'state ParsedImport, CoreFailure> {
    if let Some(parsed) = import_id
        .and_then(Value::as_str)
        .and_then(|import_id| state.imports.get(import_id))
    {
        return Ok(parsed);
    }
    let mut details = Map::new();
    if let Some(import_id) = import_id {
        details.insert("import_id".to_string(), import_id.clone());
    }
    Err(CoreFailure::with_details(
        ErrorCode::NotFound,
        format!("No parsed import {}", javascript_text(import_id)),
        details,
    ))
}

fn import_parse_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let diagram_dialect = state.require_document()?.diagram.dialect;
    let bytes = check_import_request(payload, "import.parse")?;
    start_import_parse(
        state,
        payload,
        bytes,
        Some(diagram_dialect),
        Box::new(finish_import_parse),
        environment,
    )?;
    Ok(Value::Null)
}

/// Keeps the parsed input by a new import id and answers `import.parse`. The diagram may have
/// changed while the input was parsed, so clashes are found now.
fn finish_import_parse(
    parsed: ParsedImport,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let current = &state.require_document()?.diagram;
    let found = links_to_diagram(current, &parsed, &HashSet::new());
    let mut warnings = parsed.warnings.clone();
    warnings.extend(found.warnings);
    sort_warnings(&mut warnings);
    if parsed.dialect != current.dialect {
        warnings.insert(
            0,
            ImportWarning {
                line: None,
                message: format!(
                    "The input is {} and the diagram is {}; column types are kept as written",
                    parsed.dialect.display_name(),
                    current.dialect.display_name()
                ),
            },
        );
    }
    let mut result = json!({
        "format": parsed.format,
        "dialect": parsed.dialect,
        "stats": parsed.stats(found.links.len()),
        "warnings": warnings,
        "skipped": parsed.skipped,
        "conflicts": conflicts_of(current, &parsed),
    });
    let import_id = environment.new_id();
    state.imports.insert(import_id.clone(), parsed);
    result["import_id"] = json!(import_id);
    Ok(result)
}

fn import_apply_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let document = state.require_editable_document("import.apply")?;
    let import_id = payload.get("import_id");
    let parsed = require_import(state, import_id)?;
    let on_conflict = payload.get("on_conflict").and_then(Value::as_str);
    if on_conflict != Some("keep_both") && on_conflict != Some("override") {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            "on_conflict must be keep_both or override",
        ));
    }
    let overridden = if on_conflict == Some("override") {
        overridden_table_ids(document, parsed)
    } else {
        Vec::new()
    };
    let leave_out: HashSet<&str> = overridden.iter().map(Id::as_str).collect();
    let (x, y) = match require_position(payload.get("position"), "import.apply")? {
        Some(position) => position,
        None => position_beside(document, &leave_out),
    };
    let mut operations = Vec::new();
    if !overridden.is_empty() {
        operations.push(json!({ "op": "objects.delete", "ids": overridden }));
    }
    let mut paste = paste_operation(parsed, (x, y));
    // Found again: the diagram may have changed since the input was parsed.
    let links = links_to_diagram(document, parsed, &leave_out).links;
    if !links.is_empty() {
        paste["links_to_diagram"] = json!(links);
    }
    operations.push(paste);
    // The paste takes the parsed objects as they are, typed; the history keeps the operation's
    // text, which gives the same paste on redo.
    let prepared_paste = prepared_paste(parsed)?;
    let applied =
        apply_as_one_step_with_paste(state, environment, "Import", &operations, &prepared_paste)?;
    if let Some(import_id) = import_id.and_then(Value::as_str) {
        state.imports.remove(import_id);
    }
    Ok(json!({ "revision": state.revision, "created_ids": applied.created_ids }))
}

fn import_discard_request(
    payload: &Map<String, Value>,
    state: &mut CoreState,
    _environment: &mut dyn CoreEnvironment,
) -> Result<Value, CoreFailure> {
    let import_id = payload.get("import_id");
    require_import(state, import_id)?;
    if let Some(import_id) = import_id.and_then(Value::as_str) {
        state.imports.remove(import_id);
    }
    Ok(json!({}))
}
