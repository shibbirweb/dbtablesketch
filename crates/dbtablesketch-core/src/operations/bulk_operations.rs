//! Operations on a mixed selection (`09-core-interface.md`, Bulk; `bulk-operations.ts` in the
//! TypeScript core): delete and recolor. Every id must exist when the operation starts; an object
//! already removed by an earlier delete in the same operation (a table's own column, a
//! relationship of a deleted table) is skipped.

use serde_json::{Map, Value};

use super::delete_objects::{
    GroupMembers, delete_check, delete_column, delete_enum, delete_group, delete_index,
    delete_note, delete_relationship, delete_schema, delete_table,
};
use super::{Operation, OperationContext};
use crate::document_lookup::{ObjectKind, collect_object_ids, find_table_position};
use crate::field_checks::{is_color, is_non_empty_text};
use crate::protocol::{CoreFailure, ErrorCode, javascript_text};

/// One id of the selection with the kind of object it names.
struct Target<'operation> {
    id: &'operation Value,
    kind: ObjectKind,
}

impl Target<'_> {
    fn id_text(&self) -> &str {
        self.id.as_str().unwrap_or_default()
    }

    fn details(&self) -> Map<String, Value> {
        Map::from_iter([("id".to_string(), self.id.clone())])
    }
}

/// The selection's ids with their kinds; `not_found` for an id that names nothing
/// (`requireKnownIds`).
fn require_known_ids<'operation>(
    context: &OperationContext<'_>,
    ids: Option<&'operation Value>,
) -> Result<Vec<Target<'operation>>, CoreFailure> {
    let Some(ids) = ids.and_then(Value::as_array).filter(|ids| !ids.is_empty()) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidOp,
            "ids must be a list of at least one id",
        ));
    };
    let kinds = collect_object_ids(context.document);
    ids.iter()
        .map(|id| {
            let kind = id.as_str().and_then(|id| kinds.get(id)).copied();
            kind.map(|kind| Target { id, kind }).ok_or_else(|| {
                CoreFailure::with_details(
                    ErrorCode::NotFound,
                    format!("Object {} does not exist", javascript_text(Some(id))),
                    Map::from_iter([("id".to_string(), id.clone())]),
                )
            })
        })
        .collect()
}

/// Deletes one object of the selection with the delete of its kind (`deleters`); the diagram
/// itself cannot be deleted.
fn delete_target(
    context: &mut OperationContext<'_>,
    target: &Target<'_>,
) -> Result<(), CoreFailure> {
    let id = Some(target.id);
    match target.kind {
        ObjectKind::Table => {
            if let Some(position) = find_table_position(context.document, target.id_text()) {
                delete_table(context, position);
            }
            Ok(())
        }
        ObjectKind::Group => {
            let position = context
                .document
                .schema
                .groups
                .iter()
                .position(|group| group.id == target.id_text());
            match position {
                Some(position) => delete_group(context, position, GroupMembers::Keep),
                None => Ok(()),
            }
        }
        ObjectKind::Column => delete_column(context, id),
        ObjectKind::Index => delete_index(context, id),
        ObjectKind::Check => delete_check(context, id),
        ObjectKind::Relationship => delete_relationship(context, id),
        ObjectKind::Note => delete_note(context, id),
        ObjectKind::Schema => delete_schema(context, id),
        ObjectKind::Enum => delete_enum(context, id),
        ObjectKind::Diagram => Err(CoreFailure::with_details(
            ErrorCode::InvalidOp,
            format!("A {} cannot be deleted", target.kind.name()),
            target.details(),
        )),
    }
}

/// `objects.delete { ids }`: each object with what depends on it; a group keeps its members.
pub struct ObjectsDelete;

impl Operation for ObjectsDelete {
    fn name(&self) -> &'static str {
        "objects.delete"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let targets = require_known_ids(context, operation.get("ids"))?;
        for target in &targets {
            // The diagram is always there, so its refusal comes in the same place as in the
            // TypeScript core.
            let still_exists = collect_object_ids(context.document).contains_key(target.id_text());
            if still_exists {
                delete_target(context, target)?;
            }
        }
        Ok(())
    }
}

/// `objects.recolor { ids, color }`: a note takes a note color; tables, groups and relationships
/// a hex color or `null`.
pub struct ObjectsRecolor;

impl Operation for ObjectsRecolor {
    fn name(&self) -> &'static str {
        "objects.recolor"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let targets = require_known_ids(context, operation.get("ids"))?;
        let color = operation.get("color");
        for target in &targets {
            let id = target.id_text().to_string();
            match target.kind {
                ObjectKind::Note => {
                    let Some(color) = color.filter(|color| is_non_empty_text(color)) else {
                        return Err(CoreFailure::with_details(
                            ErrorCode::InvalidOp,
                            "A note needs one of the note colors",
                            target.details(),
                        ));
                    };
                    let color = color.as_str().unwrap_or_default().to_string();
                    let position = note_position(context, &id);
                    context.recorder.replace(
                        context.document,
                        move |document| &mut document.schema.notes[position].color,
                        color,
                    );
                }
                ObjectKind::Table | ObjectKind::Group | ObjectKind::Relationship => {
                    let Some(color) = color.filter(|color| color.is_null() || is_color(color))
                    else {
                        return Err(CoreFailure::with_details(
                            ErrorCode::InvalidOp,
                            "Tables, groups and relationships take a hex color or null",
                            target.details(),
                        ));
                    };
                    let color = color.as_str().map(str::to_string);
                    set_color(context, target.kind, &id, color);
                    context.change.mark_schema_changed();
                }
                other => {
                    return Err(CoreFailure::with_details(
                        ErrorCode::InvalidOp,
                        format!("A {} has no color", other.name()),
                        target.details(),
                    ));
                }
            }
            context.change.touch([id.as_str()]);
        }
        Ok(())
    }
}

fn note_position(context: &OperationContext<'_>, note_id: &str) -> usize {
    context
        .document
        .schema
        .notes
        .iter()
        .position(|note| note.id == note_id)
        .expect("a known note id names a note")
}

/// Sets the color of the table, group or relationship with this id.
fn set_color(
    context: &mut OperationContext<'_>,
    kind: ObjectKind,
    id: &str,
    color: Option<String>,
) {
    let schema = &context.document.schema;
    let missing = "a known id names an object of its kind";
    match kind {
        ObjectKind::Table => {
            let position = find_table_position(context.document, id).expect(missing);
            context.recorder.replace(
                context.document,
                move |document| &mut document.schema.tables[position].color,
                color,
            );
        }
        ObjectKind::Group => {
            let position = schema
                .groups
                .iter()
                .position(|group| group.id == id)
                .expect(missing);
            context.recorder.replace(
                context.document,
                move |document| &mut document.schema.groups[position].color,
                color,
            );
        }
        _ => {
            let position = schema
                .relationships
                .iter()
                .position(|relationship| relationship.id == id)
                .expect(missing);
            context.recorder.replace(
                context.document,
                move |document| &mut document.schema.relationships[position].color,
                color,
            );
        }
    }
}
