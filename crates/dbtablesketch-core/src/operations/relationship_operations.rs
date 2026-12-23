//! Relationship operations (`relationship-operations.ts` in the TypeScript core). A relationship
//! is stored from the foreign key side (`from`), and its ends name columns of their own tables
//! (`06-data-model.md`, Relationship).

use serde_json::{Map, Value, json};

use super::delete_objects::delete_relationship;
use super::{Operation, OperationContext};
use crate::document_lookup::{require_relationship, require_table, require_unused_ids};
use crate::field_checks::{
    NEW_RELATIONSHIP_FIELD_CHECKS, RELATIONSHIP_FIELD_CHECKS, check_fields, is_non_empty_text,
    with_field_changes, with_fields,
};
use crate::model::{Diagram, Relationship, RelationshipEnd, RelationshipKind};
use crate::protocol::{CoreFailure, ErrorCode};

fn relationships(document: &mut Diagram) -> &mut Vec<Relationship> {
    &mut document.schema.relationships
}

/// The relationship at `position`, for the recorder.
fn relationship_at(position: usize) -> impl Fn(&mut Diagram) -> &mut Relationship {
    move |document| &mut document.schema.relationships[position]
}

/// A full relationship from a new relationship's fields; `id`, `kind`, `from` and `to` are
/// required (`buildRelationship` in `defaults.ts`).
pub fn build_relationship(
    fields: Option<&Value>,
    place: &str,
) -> Result<Relationship, CoreFailure> {
    let Some(given) = fields.and_then(Value::as_object) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidOp,
            format!("{place}: expected an object"),
        ));
    };
    check_fields(
        fields.unwrap_or(&Value::Null),
        &NEW_RELATIONSHIP_FIELD_CHECKS,
        place,
    )?;
    let has_required = given.get("id").is_some_and(is_non_empty_text)
        && ["kind", "from", "to"]
            .iter()
            .all(|key| given.contains_key(*key));
    if !has_required {
        return Err(CoreFailure::new(
            ErrorCode::InvalidOp,
            format!("{place}: a new relationship needs id, kind, from and to"),
        ));
    }
    let no_end = || RelationshipEnd {
        table_id: String::new(),
        column_ids: Vec::new(),
    };
    let base = Relationship {
        id: String::new(),
        name: None,
        kind: RelationshipKind::ManyToOne,
        from: no_end(),
        to: no_end(),
        from_optional: false,
        to_optional: false,
        on_delete: None,
        on_update: None,
        color: None,
        comment: String::new(),
    };
    with_fields(&base, given, place)
}

/// Fails with `not_found` when an end names a missing table or a column its table does not have
/// (`requireEnd`).
pub(super) fn require_end(
    document: &Diagram,
    end: &RelationshipEnd,
    side: &str,
) -> Result<(), CoreFailure> {
    let table_position = require_table(document, Some(&json!(end.table_id)))?;
    let table = &document.schema.tables[table_position];
    for column_id in &end.column_ids {
        if !table.columns.iter().any(|column| column.id == *column_id) {
            return Err(CoreFailure::with_details(
                ErrorCode::NotFound,
                format!(
                    "Column {column_id} of the {side} end is not a column of table {}",
                    table.id
                ),
                Map::from_iter([
                    ("id".to_string(), json!(column_id)),
                    ("table_id".to_string(), json!(table.id)),
                ]),
            ));
        }
    }
    Ok(())
}

/// The relationship's id and its two tables' ids, as the relationship operations touch them.
fn touched_ids(relationship: &Relationship) -> [String; 3] {
    [
        relationship.id.clone(),
        relationship.from.table_id.clone(),
        relationship.to.table_id.clone(),
    ]
}

/// `relationship.add { relationship }`.
pub struct RelationshipAdd;

impl Operation for RelationshipAdd {
    fn name(&self) -> &'static str {
        "relationship.add"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let relationship = build_relationship(operation.get("relationship"), "relationship.add")?;
        require_unused_ids(document, [relationship.id.as_str()])?;
        require_end(document, &relationship.from, "from")?;
        require_end(document, &relationship.to, "to")?;
        let touched = touched_ids(&relationship);
        let end = document.schema.relationships.len();
        context
            .recorder
            .insert_at(context.document, relationships, end, relationship);
        context.change.touch(touched.iter().map(String::as_str));
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `relationship.update { id, set }`: kind, optionality, actions, name, color and comment.
pub struct RelationshipUpdate;

impl Operation for RelationshipUpdate {
    fn name(&self) -> &'static str {
        "relationship.update"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let position = require_relationship(context.document, operation.get("id"))?;
        let updated = with_field_changes(
            &context.document.schema.relationships[position],
            operation.get("set"),
            &RELATIONSHIP_FIELD_CHECKS,
            "relationship.update",
        )?;
        let touched = touched_ids(&updated);
        context
            .recorder
            .replace(context.document, relationship_at(position), updated);
        context.change.touch(touched.iter().map(String::as_str));
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `relationship.swap { id }`: the two ends change places, each with its optionality.
pub struct RelationshipSwap;

impl Operation for RelationshipSwap {
    fn name(&self) -> &'static str {
        "relationship.swap"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let position = require_relationship(context.document, operation.get("id"))?;
        let relationship = &context.document.schema.relationships[position];
        let touched = touched_ids(relationship);
        let swapped = Relationship {
            from: relationship.to.clone(),
            to: relationship.from.clone(),
            from_optional: relationship.to_optional,
            to_optional: relationship.from_optional,
            ..relationship.clone()
        };
        context
            .recorder
            .replace(context.document, relationship_at(position), swapped);
        context.change.touch(touched.iter().map(String::as_str));
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `relationship.delete { id }`: the relationship and its layout entry.
pub struct RelationshipDelete;

impl Operation for RelationshipDelete {
    fn name(&self) -> &'static str {
        "relationship.delete"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        delete_relationship(context, operation.get("id"))
    }
}
