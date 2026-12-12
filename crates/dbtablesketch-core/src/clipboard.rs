//! The clipboard payload (`09-core-interface.md`, `clipboard.copy` and `objects.paste`;
//! `clipboard.ts` in the TypeScript core): copied tables, groups and notes with everything they
//! need, as our own JSON, so a paste in any diagram recreates them exactly. This core reads it
//! for `objects.paste`; writing it (`clipboard.copy`) comes with a later task.
//!
//! The objects stay JSON values until the paste builds each one, since the paste checks their
//! fields with the same messages as the add operations.

use std::collections::BTreeMap;

use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::model::{GroupLayout, Id, NoteLayout, RelationshipLayout, TableLayout};
use crate::protocol::{CoreFailure, ErrorCode};

/// The `format` of a clipboard payload.
pub const CLIPBOARD_FORMAT: &str = "dbtablesketch-clipboard";

/// The `format_version` this core writes.
pub const CLIPBOARD_FORMAT_VERSION: u32 = 1;

/// The copied objects of a payload's `schema`, each list in the order it was copied.
#[derive(Debug, Clone, Default)]
pub struct ClipboardSchema {
    /// Database schemas the copies use.
    pub schemas: Vec<Value>,
    /// Named enums the copied columns use.
    pub enums: Vec<Value>,
    /// Copied tables.
    pub tables: Vec<Value>,
    /// Relationships between copied tables.
    pub relationships: Vec<Value>,
    /// Copied groups.
    pub groups: Vec<Value>,
    /// Copied notes.
    pub notes: Vec<Value>,
}

/// The layout entries of the copied objects; a map the payload leaves out is empty.
#[derive(Debug, Clone, Default)]
pub struct ClipboardLayout {
    /// Table positions and sizes.
    pub tables: BTreeMap<Id, TableLayout>,
    /// Group positions and sizes.
    pub groups: BTreeMap<Id, GroupLayout>,
    /// Note positions and sizes.
    pub notes: BTreeMap<Id, NoteLayout>,
    /// Relationship line shapes.
    pub relationships: BTreeMap<Id, RelationshipLayout>,
}

/// A clipboard payload as `objects.paste` reads it.
#[derive(Debug, Clone, Default)]
pub struct ClipboardPayload {
    /// The copied objects.
    pub schema: ClipboardSchema,
    /// Their layout.
    pub layout: ClipboardLayout,
}

fn not_a_payload() -> CoreFailure {
    CoreFailure::new(
        ErrorCode::InvalidOp,
        "objects.paste: json is not a DBTableSketch clipboard payload",
    )
}

/// `invalid_op` for a part of a payload this core cannot read (the TypeScript core does not
/// check these parts).
pub fn invalid_payload_part(part: &str) -> CoreFailure {
    CoreFailure::new(
        ErrorCode::InvalidOp,
        format!("objects.paste: the payload has an invalid {part}"),
    )
}

fn copied_list(
    schema: &serde_json::Map<String, Value>,
    key: &str,
) -> Result<Vec<Value>, CoreFailure> {
    schema
        .get(key)
        .and_then(Value::as_array)
        .cloned()
        .ok_or_else(|| {
            CoreFailure::new(
                ErrorCode::InvalidOp,
                format!("objects.paste: the payload has no {key} list"),
            )
        })
}

/// One layout map of the payload; left out or `null` reads as empty (`?? {}`).
fn layout_map<Entry: DeserializeOwned>(
    layout: &serde_json::Map<String, Value>,
    key: &str,
) -> Result<BTreeMap<Id, Entry>, CoreFailure> {
    match layout.get(key) {
        None | Some(Value::Null) => Ok(BTreeMap::new()),
        Some(entries) => serde_json::from_value(entries.clone())
            .map_err(|_| invalid_payload_part(&format!("{key} layout"))),
    }
}

/// Reads the payload text of `objects.paste` (`readPayload`): our format with a `schema` that
/// has every list and a `layout`.
pub fn read_clipboard_payload(json: Option<&Value>) -> Result<ClipboardPayload, CoreFailure> {
    let payload: Value = json
        .and_then(Value::as_str)
        .and_then(|text| serde_json::from_str(text).ok())
        .ok_or_else(not_a_payload)?;
    let is_our_format = payload.get("format").and_then(Value::as_str) == Some(CLIPBOARD_FORMAT);
    let (Some(schema), Some(layout), true) = (
        payload.get("schema").and_then(Value::as_object),
        payload.get("layout").and_then(Value::as_object),
        is_our_format,
    ) else {
        return Err(not_a_payload());
    };
    let schema = ClipboardSchema {
        schemas: copied_list(schema, "schemas")?,
        enums: copied_list(schema, "enums")?,
        tables: copied_list(schema, "tables")?,
        relationships: copied_list(schema, "relationships")?,
        groups: copied_list(schema, "groups")?,
        notes: copied_list(schema, "notes")?,
    };
    let layout = ClipboardLayout {
        tables: layout_map(layout, "tables")?,
        groups: layout_map(layout, "groups")?,
        notes: layout_map(layout, "notes")?,
        relationships: layout_map(layout, "relationships")?,
    };
    Ok(ClipboardPayload { schema, layout })
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn payload_text(payload: Value) -> Value {
        json!(payload.to_string())
    }

    #[test]
    fn reads_a_payload_and_treats_missing_layout_maps_as_empty() {
        let text = payload_text(json!({
            "format": CLIPBOARD_FORMAT,
            "format_version": CLIPBOARD_FORMAT_VERSION,
            "dialect": "postgresql",
            "schema": {
                "schemas": [], "enums": [], "tables": [{ "id": "t-1", "name": "users" }],
                "relationships": [], "groups": [], "notes": [],
            },
            "layout": { "tables": { "t-1": {
                "x": 10, "y": 20, "width": 240, "collapsed": false, "locked": true,
            } } },
        }));
        let payload = read_clipboard_payload(Some(&text)).expect("a payload");
        assert_eq!(payload.schema.tables.len(), 1);
        assert_eq!(payload.layout.tables["t-1"].x, 10.0);
        assert!(payload.layout.notes.is_empty());
    }

    #[test]
    fn refuses_text_that_is_not_a_payload_and_names_a_missing_list() {
        for json in [json!("{\"tables\": []}"), json!("not json"), json!(5)] {
            let failure = read_clipboard_payload(Some(&json)).expect_err("not a payload");
            assert_eq!(
                failure.message,
                "objects.paste: json is not a DBTableSketch clipboard payload"
            );
        }
        let text = payload_text(json!({
            "format": CLIPBOARD_FORMAT,
            "schema": { "schemas": [], "enums": [], "tables": [] },
            "layout": {},
        }));
        let failure = read_clipboard_payload(Some(&text)).expect_err("no relationships list");
        assert_eq!(
            failure.message,
            "objects.paste: the payload has no relationships list"
        );
    }
}
