//! The clipboard payload (`09-core-interface.md`, `clipboard.copy` and `objects.paste`;
//! `clipboard.ts` in the TypeScript core): copied tables, groups and notes with everything they
//! need, as our own JSON, so a paste in any diagram recreates them exactly. This core reads it
//! for `objects.paste` and cuts it with [`build_clipboard`], which copying and export share.
//!
//! The objects stay JSON values until the paste builds each one, since the paste checks their
//! fields with the same messages as the add operations.

use std::collections::{BTreeMap, HashSet};

use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value};

use crate::document_lookup::{ObjectKind, collect_object_ids};
use crate::file_format::write_compact_json;
use crate::model::{
    ColumnType, Diagram, Dialect, GroupLayout, Id, NoteLayout, RelationshipLayout, SchemaSection,
    Table, TableLayout,
};
use crate::protocol::{CoreFailure, ErrorCode, javascript_text};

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

/// The objects of one cut list, typed again.
fn typed_objects<Object: DeserializeOwned>(values: Vec<Value>) -> Result<Vec<Object>, CoreFailure> {
    values
        .into_iter()
        .map(serde_json::from_value)
        .collect::<Result<_, _>>()
        .map_err(|error| {
            CoreFailure::new(
                ErrorCode::Internal,
                format!("The copied objects could not be read back: {error}"),
            )
        })
}

impl ClipboardSchema {
    /// The copied objects as a typed schema section, for a cut [`build_clipboard`] made from a
    /// diagram (its objects always read back).
    pub fn into_schema_section(self) -> Result<SchemaSection, CoreFailure> {
        Ok(SchemaSection {
            schemas: typed_objects(self.schemas)?,
            enums: typed_objects(self.enums)?,
            tables: typed_objects(self.tables)?,
            relationships: typed_objects(self.relationships)?,
            groups: typed_objects(self.groups)?,
            notes: typed_objects(self.notes)?,
        })
    }
}

/// The layout entries of the copied objects; a map the payload leaves out is empty.
#[derive(Debug, Clone, Default, Serialize)]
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
    /// Tables already built and checked (a parsed import's, `import.apply`), pasted before
    /// `schema.tables` without being read again; a payload read from text has none.
    pub typed_tables: Vec<Table>,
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

/// One copied list of the payload, moved out of it (a large paste's lists are not copied).
fn copied_list(
    schema: &mut serde_json::Map<String, Value>,
    key: &str,
) -> Result<Vec<Value>, CoreFailure> {
    schema
        .get_mut(key)
        .and_then(Value::as_array_mut)
        .map(std::mem::take)
        .ok_or_else(|| {
            CoreFailure::new(
                ErrorCode::InvalidOp,
                format!("objects.paste: the payload has no {key} list"),
            )
        })
}

/// One layout map of the payload; left out or `null` reads as empty (`?? {}`).
fn layout_map<Entry: DeserializeOwned>(
    layout: &mut serde_json::Map<String, Value>,
    key: &str,
) -> Result<BTreeMap<Id, Entry>, CoreFailure> {
    match layout.get_mut(key) {
        None | Some(Value::Null) => Ok(BTreeMap::new()),
        Some(entries) => serde_json::from_value(std::mem::take(entries))
            .map_err(|_| invalid_payload_part(&format!("{key} layout"))),
    }
}

/// Reads the payload text of `objects.paste` (`readPayload`): our format with a `schema` that
/// has every list and a `layout`.
pub fn read_clipboard_payload(json: Option<&Value>) -> Result<ClipboardPayload, CoreFailure> {
    let mut payload: Map<String, Value> = json
        .and_then(Value::as_str)
        .and_then(|text| serde_json::from_str(text).ok())
        .ok_or_else(not_a_payload)?;
    let is_our_format = payload.get("format").and_then(Value::as_str) == Some(CLIPBOARD_FORMAT);
    let (Some(Value::Object(mut schema)), Some(Value::Object(mut layout)), true) = (
        payload.remove("schema"),
        payload.remove("layout"),
        is_our_format,
    ) else {
        return Err(not_a_payload());
    };
    let (schema, layout) = (&mut schema, &mut layout);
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
    Ok(ClipboardPayload {
        schema,
        layout,
        typed_tables: Vec::new(),
    })
}

/// A payload as `clipboard.copy` writes it, with the TypeScript field order.
#[derive(Serialize)]
struct ClipboardText<'cut> {
    format: &'static str,
    format_version: u32,
    dialect: Dialect,
    schema: &'cut SchemaSection,
    layout: &'cut ClipboardLayout,
}

/// The payload's JSON text as `clipboard.copy` gives it (`JSON.stringify` of the payload): compact,
/// with numbers as JavaScript writes them and each object's fields in the TypeScript order. The
/// layout maps are sorted by id, where the TypeScript core keeps the document's order (D4).
pub fn clipboard_json_text(
    dialect: Dialect,
    schema: &SchemaSection,
    layout: &ClipboardLayout,
) -> String {
    write_compact_json(&ClipboardText {
        format: CLIPBOARD_FORMAT,
        format_version: CLIPBOARD_FORMAT_VERSION,
        dialect,
        schema,
        layout,
    })
}

/// The objects of a list as JSON values, in their order.
fn json_values<Object: Serialize>(objects: &[&Object]) -> Vec<Value> {
    objects
        .iter()
        .map(|object| {
            serde_json::to_value(object)
                .expect("a model object always serializes: every value is JSON")
        })
        .collect()
}

/// The entries of a layout map whose ids are kept.
fn kept_entries<Entry: Clone>(
    entries: &BTreeMap<Id, Entry>,
    kept_ids: &HashSet<&str>,
) -> BTreeMap<Id, Entry> {
    entries
        .iter()
        .filter(|(id, _)| kept_ids.contains(id.as_str()))
        .map(|(id, entry)| (id.clone(), entry.clone()))
        .collect()
}

/// Cuts the payload for copying or export (`buildClipboard`): the tables, groups and notes of
/// `ids`, a group with its tables and notes, the relationships whose two tables are both in, the
/// enums those tables use, the schemas of the tables and enums, and the layout entries of what
/// is kept. Each list keeps the document's order. `request_type` names the request in the error
/// for no ids; a caller whose `ids` is not a list passes an empty slice.
pub fn build_clipboard(
    document: &Diagram,
    ids: &[Value],
    request_type: &str,
) -> Result<ClipboardPayload, CoreFailure> {
    if ids.is_empty() {
        return Err(CoreFailure::new(
            ErrorCode::InvalidRequest,
            format!("{request_type} needs at least one id"),
        ));
    }
    let known_ids = collect_object_ids(document);
    let mut group_ids: HashSet<&str> = HashSet::new();
    let mut table_ids: HashSet<&str> = HashSet::new();
    let mut note_ids: HashSet<&str> = HashSet::new();
    for id in ids {
        let known_kind = id.as_str().and_then(|text| known_ids.get_key_value(text));
        let Some((&known_id, &kind)) = known_kind else {
            let mut details = Map::new();
            details.insert("id".to_owned(), id.clone());
            return Err(CoreFailure::with_details(
                ErrorCode::NotFound,
                format!("Object {} does not exist", javascript_text(Some(id))),
                details,
            ));
        };
        match kind {
            ObjectKind::Group => {
                group_ids.insert(known_id);
            }
            ObjectKind::Table => {
                table_ids.insert(known_id);
            }
            ObjectKind::Note => {
                note_ids.insert(known_id);
            }
            _ => {}
        }
    }
    let schema = &document.schema;
    let is_in_kept_group = |group_id: &Option<Id>| {
        group_id
            .as_deref()
            .is_some_and(|group_id| group_ids.contains(group_id))
    };
    for table in &schema.tables {
        if is_in_kept_group(&table.group_id) {
            table_ids.insert(table.id.as_str());
        }
    }
    for note in &schema.notes {
        if is_in_kept_group(&note.group_id) {
            note_ids.insert(note.id.as_str());
        }
    }
    let tables: Vec<_> = schema
        .tables
        .iter()
        .filter(|table| table_ids.contains(table.id.as_str()))
        .collect();
    let used_enum_ids: HashSet<&str> = tables
        .iter()
        .flat_map(|table| &table.columns)
        .filter_map(|column| match &column.column_type {
            ColumnType::NamedEnum { enum_id, .. } => Some(enum_id.as_str()),
            ColumnType::Named { .. } => None,
        })
        .collect();
    let enums: Vec<_> = schema
        .enums
        .iter()
        .filter(|named_enum| used_enum_ids.contains(named_enum.id.as_str()))
        .collect();
    let used_schema_ids: HashSet<&str> = tables
        .iter()
        .filter_map(|table| table.schema_id.as_deref())
        .chain(
            enums
                .iter()
                .filter_map(|named_enum| named_enum.schema_id.as_deref()),
        )
        .collect();
    let schemas: Vec<_> = schema
        .schemas
        .iter()
        .filter(|namespace| used_schema_ids.contains(namespace.id.as_str()))
        .collect();
    let relationships: Vec<_> = schema
        .relationships
        .iter()
        .filter(|relationship| {
            table_ids.contains(relationship.from.table_id.as_str())
                && table_ids.contains(relationship.to.table_id.as_str())
        })
        .collect();
    let relationship_ids: HashSet<&str> = relationships
        .iter()
        .map(|relationship| relationship.id.as_str())
        .collect();
    let groups: Vec<_> = schema
        .groups
        .iter()
        .filter(|group| group_ids.contains(group.id.as_str()))
        .collect();
    let notes: Vec<_> = schema
        .notes
        .iter()
        .filter(|note| note_ids.contains(note.id.as_str()))
        .collect();
    let layout = &document.layout;
    Ok(ClipboardPayload {
        schema: ClipboardSchema {
            schemas: json_values(&schemas),
            enums: json_values(&enums),
            tables: json_values(&tables),
            relationships: json_values(&relationships),
            groups: json_values(&groups),
            notes: json_values(&notes),
        },
        layout: ClipboardLayout {
            tables: kept_entries(&layout.tables, &table_ids),
            groups: kept_entries(&layout.groups, &group_ids),
            notes: kept_entries(&layout.notes, &note_ids),
            relationships: kept_entries(&layout.relationships, &relationship_ids),
        },
        typed_tables: Vec::new(),
    })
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
