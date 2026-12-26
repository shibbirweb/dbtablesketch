//! `objects.paste` (`paste-operations.ts` in the TypeScript core): recreates a clipboard payload
//! (`crate::clipboard`) at a position with new ids. A pasted table whose name is taken gets
//! `_copy` (then `_copy_2`, ...); enums and schemas join the ones with the same name in this
//! diagram, or are added. With `renames_clashes` (Keep both of our own files, IM-11.2) an enum or
//! group whose name is taken gets `_copy` as tables do. Types are kept as they were copied; a
//! default that casts to an enum follows the name the enum has here.
//!
//! New ids come from the context in the TypeScript core's order (each schema and enum added,
//! each group, then per table its id, its columns, their checks, its indexes and its checks, then
//! each relationship and note), so a redo gets the same ids again.

use std::collections::{HashMap, HashSet};

use serde_json::{Map, Value};

use super::enum_casts::{EnumTypeName, column_default_with_renamed_enum};
use super::note_operations::DEFAULT_NOTE_COLOR;
use super::relationship_operations::{build_relationship, require_end};
use super::table_operations::{TakenNames, require_position};
use super::{Operation, OperationContext};
use crate::clipboard::{ClipboardPayload, invalid_payload_part, read_clipboard_payload};
use crate::defaults::{build_table, name_key};
use crate::field_checks::{
    FieldCheck, GROUP_FIELD_CHECKS, NOTE_FIELD_CHECKS, check_fields, is_non_empty_text, with_fields,
};
use crate::identity_columns::complete_identity;
use crate::model::{
    ColumnType, Diagram, Enum, FontSize, Group, Id, IndexPart, Note, Records, RelationshipEnd,
    Schema, Table, TableLayout,
};
use crate::protocol::{CoreFailure, ErrorCode};
use crate::schema_names::{is_default_schema_name, schema_name_key};

/// The ids of copied objects and the ids their pasted copies (or the objects they joined) have.
#[derive(Default)]
struct IdMap {
    new_ids: HashMap<Id, Id>,
    /// Copied schemas named as this diagram's default schema, which a diagram writes as none.
    default_schema_ids: HashSet<Id>,
}

impl IdMap {
    fn set(&mut self, copied_id: &str, new_id: &str) {
        self.new_ids
            .insert(copied_id.to_string(), new_id.to_string());
    }

    /// The new id of a copied object, or the id itself when the payload did not bring it.
    fn mapped(&self, id: &str) -> Id {
        self.new_ids
            .get(id)
            .cloned()
            .unwrap_or_else(|| id.to_string())
    }

    /// The schema a copied table or enum is in here, none for the default one (`schemaFor`).
    fn schema_for(&self, schema_id: Option<&str>) -> Option<Id> {
        schema_id
            .filter(|schema_id| !self.default_schema_ids.contains(*schema_id))
            .map(|schema_id| self.mapped(schema_id))
    }
}

/// Moves a copied position so the copies' top left corner lands on the paste position.
#[derive(Clone, Copy)]
struct Shift {
    position: (f64, f64),
    left: f64,
    top: f64,
}

impl Shift {
    fn new(payload: &ClipboardPayload, position: (f64, f64)) -> Self {
        let layout = &payload.layout;
        let corners: Vec<(f64, f64)> = layout
            .tables
            .values()
            .map(|entry| (entry.x, entry.y))
            .chain(layout.groups.values().map(|entry| (entry.x, entry.y)))
            .chain(layout.notes.values().map(|entry| (entry.x, entry.y)))
            .collect();
        let finite_or_zero = |value: f64| if value.is_finite() { value } else { 0.0 };
        let left = corners
            .iter()
            .map(|corner| corner.0)
            .fold(f64::INFINITY, f64::min);
        let top = corners
            .iter()
            .map(|corner| corner.1)
            .fold(f64::INFINITY, f64::min);
        Self {
            position,
            left: finite_or_zero(left),
            top: finite_or_zero(top),
        }
    }

    fn shifted(self, x: f64, y: f64) -> (f64, f64) {
        (
            self.position.0 + x - self.left,
            self.position.1 + y - self.top,
        )
    }
}

/// The text of a copied object's field, when it is text.
fn text_field<'value>(copied: &'value Value, field: &str) -> Option<&'value str> {
    copied.get(field).and_then(Value::as_str)
}

/// The field checks of a pasted group or note: its fields plus its id.
fn checks_with_id(checks: &[(&'static str, FieldCheck)]) -> Vec<(&'static str, FieldCheck)> {
    let id_check: (&'static str, FieldCheck) = ("id", is_non_empty_text);
    std::iter::once(id_check)
        .chain(checks.iter().copied())
        .collect()
}

/// A copied object's fields without its id, checked with `checks` (`checkFields`).
fn checked_fields_without_id(
    copied: &Value,
    checks: &[(&'static str, FieldCheck)],
    place: &str,
) -> Result<Map<String, Value>, CoreFailure> {
    let mut fields = check_fields(copied, &checks_with_id(checks), place)?.clone();
    fields.remove("id");
    Ok(fields)
}

struct Paste<'payload, 'context, 'run> {
    payload: &'payload ClipboardPayload,
    context: &'context mut OperationContext<'run>,
    id_map: IdMap,
    /// The name each copied enum had and the one it has here, by its copied id.
    enum_names: HashMap<Id, (EnumTypeName, EnumTypeName)>,
    shift: Shift,
}

impl Paste<'_, '_, '_> {
    fn new_id(&mut self) -> Id {
        (self.context.new_id)()
    }

    fn document(&self) -> &Diagram {
        self.context.document
    }

    fn paste_schemas(&mut self) -> Result<(), CoreFailure> {
        for namespace in &self.payload.schema.schemas {
            let (Some(copied_id), Some(name)) =
                (text_field(namespace, "id"), text_field(namespace, "name"))
            else {
                return Err(invalid_payload_part("schema"));
            };
            let dialect = self.document().dialect;
            if is_default_schema_name(dialect, name) {
                let copied_id = copied_id.to_string();
                self.id_map.default_schema_ids.insert(copied_id);
                continue;
            }
            let key = schema_name_key(dialect, name);
            let existing = self
                .document()
                .schema
                .schemas
                .iter()
                .find(|candidate| schema_name_key(dialect, &candidate.name) == key)
                .map(|existing| existing.id.clone());
            if let Some(existing_id) = existing {
                self.id_map.set(copied_id, &existing_id);
                continue;
            }
            let added = Schema {
                id: self.new_id(),
                name: name.to_string(),
                comment: text_field(namespace, "comment")
                    .unwrap_or_default()
                    .to_string(),
            };
            self.id_map.set(copied_id, &added.id);
            let added_id = added.id.clone();
            let end = self.document().schema.schemas.len();
            self.context.recorder.insert_at(
                self.context.document,
                |document| &mut document.schema.schemas,
                end,
                added,
            );
            self.context.change.touch([added_id.as_str()]);
        }
        Ok(())
    }

    /// The name a copied enum had where it was copied.
    fn copied_enum_name(&self, named_enum: &Value, name: &str) -> EnumTypeName {
        let schema_name = text_field(named_enum, "schema_id").and_then(|schema_id| {
            let copied_name = self
                .payload
                .schema
                .schemas
                .iter()
                .find(|namespace| text_field(namespace, "id") == Some(schema_id))
                .and_then(|namespace| text_field(namespace, "name"));
            let schemas_here = &self.document().schema.schemas;
            copied_name.map(str::to_string).or_else(|| {
                schemas_here
                    .iter()
                    .find(|namespace| namespace.id == schema_id)
                    .map(|namespace| namespace.name.clone())
            })
        });
        EnumTypeName {
            schema_name,
            name: name.to_string(),
        }
    }

    fn paste_enums(&mut self, renames_clashes: bool) -> Result<(), CoreFailure> {
        let mut taken_names = TakenNames::default();
        for named_enum in &self.document().schema.enums {
            taken_names.add(named_enum.schema_id.as_deref(), &named_enum.name);
        }
        let enum_names_of_payload: Vec<&str> = (self.payload.schema.enums.iter())
            .filter_map(|named_enum| text_field(named_enum, "name"))
            .collect();
        for named_enum in &self.payload.schema.enums {
            let (Some(copied_id), Some(name)) =
                (text_field(named_enum, "id"), text_field(named_enum, "name"))
            else {
                return Err(invalid_payload_part("enum"));
            };
            let schema_id = self.id_map.schema_for(text_field(named_enum, "schema_id"));
            let copied_name = self.copied_enum_name(named_enum, name);
            // Case does not tell two enums apart, unless the payload has both: PostgreSQL's
            // `"Mood"` and `mood` (#461).
            let mut in_schema = self
                .document()
                .schema
                .enums
                .iter()
                .filter(|candidate| candidate.schema_id == schema_id);
            let existing = in_schema
                .clone()
                .find(|candidate| candidate.name == name)
                .or_else(|| {
                    in_schema.find(|candidate| {
                        name_key(&candidate.name) == name_key(name)
                            && !enum_names_of_payload.contains(&candidate.name.as_str())
                    })
                })
                .map(|existing| {
                    let name_here = EnumTypeName::of(existing, &self.document().schema.schemas);
                    (existing.id.clone(), name_here)
                });
            let is_taken = existing.is_some();
            if let Some((existing_id, name_here)) = existing.filter(|_| !renames_clashes) {
                self.id_map.set(copied_id, &existing_id);
                self.enum_names
                    .insert(copied_id.to_string(), (copied_name, name_here));
                continue;
            }
            // The name as it is, unless it is taken and clashes are renamed.
            let name = if is_taken {
                taken_names.unique_name(schema_id.as_deref(), name)
            } else {
                name.to_string()
            };
            taken_names.add(schema_id.as_deref(), &name);
            let mut fields = named_enum.clone();
            fields["name"] = Value::String(name);
            fields["id"] = Value::String(self.new_id());
            fields["schema_id"] = schema_id.map_or(Value::Null, Value::String);
            let added: Enum =
                serde_json::from_value(fields).map_err(|_| invalid_payload_part("enum"))?;
            self.id_map.set(copied_id, &added.id);
            let name_here = EnumTypeName::of(&added, &self.document().schema.schemas);
            self.enum_names
                .insert(copied_id.to_string(), (copied_name, name_here));
            let added_id = added.id.clone();
            let end = self.document().schema.enums.len();
            self.context.recorder.insert_at(
                self.context.document,
                |document| &mut document.schema.enums,
                end,
                added,
            );
            self.context.change.touch([added_id.as_str()]);
        }
        Ok(())
    }

    fn paste_groups(&mut self, renames_clashes: bool) -> Result<(), CoreFailure> {
        let mut taken_names = TakenNames::default();
        for group in &self.document().schema.groups {
            taken_names.add(None, &group.name);
        }
        for copied in &self.payload.schema.groups {
            let fields =
                checked_fields_without_id(copied, &GROUP_FIELD_CHECKS, "objects.paste group")?;
            let base = Group {
                id: self.new_id(),
                name: String::new(),
                color: None,
                comment: String::new(),
            };
            let mut group = with_fields(&base, &fields, "objects.paste group")?;
            if renames_clashes {
                group.name = taken_names.unique_name(None, &group.name);
                taken_names.add(None, &group.name);
            }
            let copied_id = text_field(copied, "id").unwrap_or_default();
            self.id_map.set(copied_id, &group.id);
            let group_id = group.id.clone();
            let end = self.document().schema.groups.len();
            self.context.recorder.insert_at(
                self.context.document,
                |document| &mut document.schema.groups,
                end,
                group,
            );
            if let Some(layout) = self.payload.layout.groups.get(copied_id) {
                let mut layout = layout.clone();
                (layout.x, layout.y) = self.shift.shifted(layout.x, layout.y);
                self.context.recorder.set_entry(
                    self.context.document,
                    |document| &mut document.layout.groups,
                    group_id.clone(),
                    layout,
                );
            }
            self.context.change.touch([group_id.as_str()]);
        }
        Ok(())
    }

    /// The group a pasted member joins: the pasted copy of its group, the group itself when it
    /// is in this diagram, or none (`groupFor`).
    fn group_for(&self, group_id: Option<&str>) -> Option<Id> {
        let group_id = group_id?;
        if let Some(new_id) = self.id_map.new_ids.get(group_id) {
            return Some(new_id.clone());
        }
        self.document()
            .schema
            .groups
            .iter()
            .any(|group| group.id == group_id)
            .then(|| group_id.to_string())
    }

    /// The copied table at `position`: a typed one as it is, else built from its JSON fields.
    fn copied_table(&self, position: usize) -> Result<Table, CoreFailure> {
        let typed_tables = &self.payload.typed_tables;
        if let Some(typed_table) = typed_tables.get(position) {
            return Ok(typed_table.clone());
        }
        let default_type = &self.document().settings.default_column_type;
        build_table(
            self.payload
                .schema
                .tables
                .get(position - typed_tables.len()),
            "objects.paste table",
            default_type,
        )
    }

    fn paste_tables(&mut self, names_copies: bool) -> Result<(), CoreFailure> {
        let table_count = self.payload.typed_tables.len() + self.payload.schema.tables.len();
        let mut taken_names = TakenNames::of(self.document());
        for position in 0..table_count {
            let mut table = self.copied_table(position)?;
            let copied_id = table.id.clone();
            let table_id = self.new_id();
            self.id_map.set(&copied_id, &table_id);
            for column in &table.columns {
                let column_id = self.new_id();
                self.id_map.set(&column.id, &column_id);
            }
            let dialect = self.document().dialect;
            for column in &mut table.columns {
                complete_identity(column, dialect);
                column.id = self.id_map.mapped(&column.id);
                if let ColumnType::NamedEnum { enum_id, .. } = &mut column.column_type {
                    let new_default = self.enum_names.get(enum_id).and_then(|(before, after)| {
                        column_default_with_renamed_enum(column.default.as_ref(), before, after)
                    });
                    if new_default.is_some() {
                        column.default = new_default;
                    }
                    *enum_id = self.id_map.mapped(enum_id);
                }
                for check in &mut column.checks {
                    check.id = (self.context.new_id)();
                }
            }
            table.id = table_id.clone();
            table.schema_id = self.id_map.schema_for(table.schema_id.as_deref());
            table.name = if names_copies {
                taken_names.copy_name(table.schema_id.as_deref(), &table.name)
            } else {
                taken_names.unique_name(table.schema_id.as_deref(), &table.name)
            };
            taken_names.add(table.schema_id.as_deref(), &table.name);
            table.group_id = self.group_for(table.group_id.as_deref());
            for index in &mut table.indexes {
                index.id = (self.context.new_id)();
                for part in &mut index.parts {
                    if let IndexPart::Column { column_id, .. } = part {
                        *column_id = self.id_map.mapped(column_id);
                    }
                }
            }
            for check in &mut table.checks {
                check.id = (self.context.new_id)();
            }
            table.records = table.records.take().map(|records| Records {
                columns: records
                    .columns
                    .iter()
                    .map(|column_id| self.id_map.mapped(column_id))
                    .collect(),
                rows: records.rows,
            });
            let touched: Vec<Id> = std::iter::once(table_id.clone())
                .chain(table.columns.iter().map(|column| column.id.clone()))
                .collect();
            let end = self.document().schema.tables.len();
            self.context.recorder.insert_at(
                self.context.document,
                |document| &mut document.schema.tables,
                end,
                table,
            );
            let mut layout = self
                .payload
                .layout
                .tables
                .get(&copied_id)
                .cloned()
                .unwrap_or(TableLayout {
                    x: 0.0,
                    y: 0.0,
                    width: 240.0,
                    collapsed: false,
                    locked: false,
                });
            (layout.x, layout.y) = self.shift.shifted(layout.x, layout.y);
            // A pasted table is never locked (TB-14.1), whatever the copied one was.
            layout.locked = false;
            self.context.recorder.set_entry(
                self.context.document,
                |document| &mut document.layout.tables,
                table_id,
                layout,
            );
            self.context
                .change
                .touch(touched.iter().map(String::as_str));
        }
        Ok(())
    }

    /// A copied relationship's end on the pasted table.
    fn mapped_end(&self, end: &RelationshipEnd) -> RelationshipEnd {
        RelationshipEnd {
            table_id: self.id_map.mapped(&end.table_id),
            column_ids: end
                .column_ids
                .iter()
                .map(|column_id| self.id_map.mapped(column_id))
                .collect(),
        }
    }

    fn paste_relationships(&mut self) -> Result<(), CoreFailure> {
        for copied in &self.payload.schema.relationships {
            let mut relationship = build_relationship(Some(copied), "objects.paste relationship")?;
            let copied_id = relationship.id.clone();
            relationship.from = self.mapped_end(&relationship.from);
            relationship.to = self.mapped_end(&relationship.to);
            relationship.id = self.new_id();
            let relationship_id = relationship.id.clone();
            let end = self.document().schema.relationships.len();
            self.context.recorder.insert_at(
                self.context.document,
                |document| &mut document.schema.relationships,
                end,
                relationship,
            );
            if let Some(layout) = self.payload.layout.relationships.get(&copied_id) {
                let mut layout = layout.clone();
                // A hand-shaped line's runs are canvas positions, so they move too; a bend is
                // relative.
                if let Some(route) = &mut layout.route {
                    for x in &mut route.vertical_xs {
                        *x = self.shift.shifted(*x, 0.0).0;
                    }
                    for y in &mut route.horizontal_ys {
                        *y = self.shift.shifted(0.0, *y).1;
                    }
                }
                self.context.recorder.set_entry(
                    self.context.document,
                    |document| &mut document.layout.relationships,
                    relationship_id.clone(),
                    layout,
                );
            }
            self.context.change.touch([relationship_id.as_str()]);
        }
        Ok(())
    }

    /// An import's foreign keys to tables already here (IM-13): only `from` is a pasted table.
    fn paste_links_to_diagram(&mut self, links: &[Value]) -> Result<(), CoreFailure> {
        for link in links {
            let mut relationship = build_relationship(Some(link), "objects.paste link")?;
            relationship.from = self.mapped_end(&relationship.from);
            relationship.id = self.new_id();
            require_end(self.document(), &relationship.from, "from")?;
            require_end(self.document(), &relationship.to, "to")?;
            let touched = [relationship.id.clone(), relationship.to.table_id.clone()];
            let end = self.document().schema.relationships.len();
            self.context.recorder.insert_at(
                self.context.document,
                |document| &mut document.schema.relationships,
                end,
                relationship,
            );
            self.context
                .change
                .touch(touched.iter().map(String::as_str));
        }
        Ok(())
    }

    fn paste_notes(&mut self) -> Result<(), CoreFailure> {
        for copied in &self.payload.schema.notes {
            let fields =
                checked_fields_without_id(copied, &NOTE_FIELD_CHECKS, "objects.paste note")?;
            let base = Note {
                id: self.new_id(),
                name: None,
                content: String::new(),
                color: DEFAULT_NOTE_COLOR.to_string(),
                font_size: FontSize::M,
                group_id: None,
            };
            let mut note = with_fields(&base, &fields, "objects.paste note")?;
            note.group_id = self.group_for(text_field(copied, "group_id"));
            let note_id = note.id.clone();
            let end = self.document().schema.notes.len();
            self.context.recorder.insert_at(
                self.context.document,
                |document| &mut document.schema.notes,
                end,
                note,
            );
            let copied_id = text_field(copied, "id").unwrap_or_default();
            if let Some(layout) = self.payload.layout.notes.get(copied_id) {
                let mut layout = layout.clone();
                (layout.x, layout.y) = self.shift.shifted(layout.x, layout.y);
                self.context.recorder.set_entry(
                    self.context.document,
                    |document| &mut document.layout.notes,
                    note_id.clone(),
                    layout,
                );
            }
            self.context.change.touch([note_id.as_str()]);
        }
        Ok(())
    }
}

/// An optional field that is true or false; false when it is left out.
fn optional_flag(operation: &Map<String, Value>, field: &str) -> Result<bool, CoreFailure> {
    match operation.get(field) {
        None => Ok(false),
        Some(Value::Bool(flag)) => Ok(*flag),
        Some(_) => Err(CoreFailure::new(
            ErrorCode::InvalidOp,
            format!("objects.paste: {field} must be true or false"),
        )),
    }
}

/// `objects.paste { json, position, name_copies?, renames_clashes?, links_to_diagram? }`.
pub struct ObjectsPaste;

impl Operation for ObjectsPaste {
    fn name(&self) -> &'static str {
        "objects.paste"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let Some(position) = require_position(operation.get("position"), "objects.paste")? else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                "objects.paste needs a position",
            ));
        };
        let names_copies = optional_flag(operation, "name_copies")?;
        let renames_clashes = optional_flag(operation, "renames_clashes")?;
        let links = match operation.get("links_to_diagram") {
            None => &[],
            Some(Value::Array(links)) => links.as_slice(),
            Some(_) => {
                return Err(CoreFailure::new(
                    ErrorCode::InvalidOp,
                    "objects.paste: links_to_diagram must be a list",
                ));
            }
        };
        let read_payload;
        let payload = match context.prepared_paste {
            Some(prepared_paste) => prepared_paste,
            None => {
                read_payload = read_clipboard_payload(operation.get("json"))?;
                &read_payload
            }
        };
        let mut paste = Paste {
            shift: Shift::new(payload, position),
            payload,
            context,
            id_map: IdMap::default(),
            enum_names: HashMap::new(),
        };
        paste.paste_schemas()?;
        paste.paste_enums(renames_clashes)?;
        paste.paste_groups(renames_clashes)?;
        paste.paste_tables(names_copies)?;
        paste.paste_relationships()?;
        paste.paste_links_to_diagram(links)?;
        paste.paste_notes()?;
        paste.context.change.mark_schema_changed();
        Ok(())
    }
}
