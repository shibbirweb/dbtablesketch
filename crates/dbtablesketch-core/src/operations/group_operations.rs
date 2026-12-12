//! Group operations (`group-operations.ts` in the TypeScript core). Membership lives on the
//! members (`table.group_id`, `note.group_id`), so a table is in one group at most
//! (`06-data-model.md`, Group). A new group is placed around its members.

use std::collections::HashSet;

use serde_json::{Map, Value};

use super::delete_objects::{GroupMembers, delete_group};
use super::{Operation, OperationContext};
use crate::document_lookup::{ObjectKind, collect_object_ids, require_group, require_unused_ids};
use crate::field_checks::{
    GROUP_FIELD_CHECKS, check_fields, is_non_empty_text, is_whole_number, with_field_changes,
    with_fields,
};
use crate::geometry::{DEFAULT_GROUP_SIZE, IndexEntry, ViewOptions, index_entry_for};
use crate::model::{Diagram, Group, GroupLayout, Id};
use crate::protocol::{CoreFailure, ErrorCode, javascript_text};

/// The space between a new group's edges and its members' boxes.
const GROUP_PADDING: f64 = 40.0;

fn groups(document: &mut Diagram) -> &mut Vec<Group> {
    &mut document.schema.groups
}

/// The member ids an operation gives: tables and notes that exist (`requireMembers`).
fn require_members(document: &Diagram, member_ids: Option<&Value>) -> Result<Vec<Id>, CoreFailure> {
    let Some(member_ids) = member_ids.and_then(Value::as_array) else {
        return Err(CoreFailure::new(
            ErrorCode::InvalidOp,
            "member_ids must be a list of table and note ids",
        ));
    };
    let kinds = collect_object_ids(document);
    let mut members = Vec::with_capacity(member_ids.len());
    for member_id in member_ids {
        let details = || Map::from_iter([("id".to_string(), member_id.clone())]);
        let kind = member_id.as_str().and_then(|id| kinds.get(id)).copied();
        let Some(kind) = kind else {
            return Err(CoreFailure::with_details(
                ErrorCode::NotFound,
                format!("Object {} does not exist", javascript_text(Some(member_id))),
                details(),
            ));
        };
        if kind != ObjectKind::Table && kind != ObjectKind::Note {
            return Err(CoreFailure::with_details(
                ErrorCode::InvalidOp,
                format!("Only tables and notes join groups, not a {}", kind.name()),
                details(),
            ));
        }
        members.push(member_id.as_str().unwrap_or_default().to_string());
    }
    Ok(members)
}

/// Puts exactly `member_ids` in the group: listed members join, others leave (`setMembers`).
/// Tables first, then notes, each in document order, as the TypeScript core touches them.
fn set_members(context: &mut OperationContext<'_>, group_id: &str, member_ids: &[Id]) {
    let wanted: HashSet<&str> = member_ids.iter().map(String::as_str).collect();
    for table_position in 0..context.document.schema.tables.len() {
        let table = &context.document.schema.tables[table_position];
        let Some(new_group_id) = membership_change(&wanted, &table.id, &table.group_id, group_id)
        else {
            continue;
        };
        let table_id = table.id.clone();
        let left_group_id = table.group_id.clone().filter(|_| new_group_id.is_some());
        context.change.touch(left_group_id.as_deref());
        context.recorder.replace(
            context.document,
            move |document| &mut document.schema.tables[table_position].group_id,
            new_group_id,
        );
        context.change.touch([table_id.as_str()]);
    }
    for note_position in 0..context.document.schema.notes.len() {
        let note = &context.document.schema.notes[note_position];
        let Some(new_group_id) = membership_change(&wanted, &note.id, &note.group_id, group_id)
        else {
            continue;
        };
        let note_id = note.id.clone();
        let left_group_id = note.group_id.clone().filter(|_| new_group_id.is_some());
        context.change.touch(left_group_id.as_deref());
        context.recorder.replace(
            context.document,
            move |document| &mut document.schema.notes[note_position].group_id,
            new_group_id,
        );
        context.change.touch([note_id.as_str()]);
    }
}

/// The group a member moves to (`Some(Some(group))` to join, `Some(None)` to leave), or `None`
/// when its membership stays as it is.
fn membership_change(
    wanted: &HashSet<&str>,
    member_id: &str,
    member_group_id: &Option<Id>,
    group_id: &str,
) -> Option<Option<Id>> {
    let is_in_group = member_group_id.as_deref() == Some(group_id);
    let is_wanted = wanted.contains(member_id);
    if is_wanted && !is_in_group {
        Some(Some(group_id.to_string()))
    } else if !is_wanted && is_in_group {
        Some(None)
    } else {
        None
    }
}

/// A new group's box: around its members' boxes with padding, or the default size at 0, 0.
fn layout_around(boxes: &[IndexEntry]) -> GroupLayout {
    if boxes.is_empty() {
        return GroupLayout {
            x: 0.0,
            y: 0.0,
            width: DEFAULT_GROUP_SIZE.0,
            height: DEFAULT_GROUP_SIZE.1,
            collapsed: false,
        };
    }
    let smallest =
        |edge: fn(&IndexEntry) -> f64| boxes.iter().map(edge).fold(f64::INFINITY, f64::min);
    let largest =
        |edge: fn(&IndexEntry) -> f64| boxes.iter().map(edge).fold(f64::NEG_INFINITY, f64::max);
    let left = smallest(|entry| entry.x);
    let top = smallest(|entry| entry.y);
    GroupLayout {
        x: left - GROUP_PADDING,
        y: top - GROUP_PADDING,
        width: largest(|entry| entry.x + entry.w) - left + GROUP_PADDING * 2.0,
        height: largest(|entry| entry.y + entry.h) - top + GROUP_PADDING * 2.0,
        collapsed: false,
    }
}

/// `group.add { group, member_ids }`: a group placed around its members, which join it.
pub struct GroupAdd;

impl Operation for GroupAdd {
    fn name(&self) -> &'static str {
        "group.add"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let Some(given) = operation
            .get("group")
            .and_then(Value::as_object)
            .filter(|given| given.get("id").is_some_and(is_non_empty_text))
        else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                "group.add: a new group needs an id and a name",
            ));
        };
        let mut fields = given.clone();
        let id = fields.remove("id").unwrap_or_default();
        check_fields(
            &Value::Object(fields.clone()),
            &GROUP_FIELD_CHECKS,
            "group.add",
        )?;
        if !fields.get("name").is_some_and(Value::is_string) {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                "group.add: a new group needs a name",
            ));
        }
        let id = id.as_str().unwrap_or_default().to_string();
        require_unused_ids(document, [id.as_str()])?;
        let member_ids = require_members(document, operation.get("member_ids"))?;
        let base = Group {
            id: id.clone(),
            name: String::new(),
            color: None,
            comment: String::new(),
        };
        let group = with_fields(&base, &fields, "group.add")?;
        let end = document.schema.groups.len();
        context
            .recorder
            .insert_at(context.document, groups, end, group);
        // The TypeScript core sizes the group with the default view options.
        let boxes: Vec<IndexEntry> = member_ids
            .iter()
            .filter_map(|member_id| {
                index_entry_for(context.document, member_id, ViewOptions::default())
            })
            .collect();
        context.recorder.set_entry(
            context.document,
            |document| &mut document.layout.groups,
            id.clone(),
            layout_around(&boxes),
        );
        set_members(context, &id, &member_ids);
        context.change.touch([id.as_str()]);
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `group.update { id, set }`: name, color and comment.
pub struct GroupUpdate;

impl Operation for GroupUpdate {
    fn name(&self) -> &'static str {
        "group.update"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let position = require_group(context.document, operation.get("id"))?;
        let updated = with_field_changes(
            &context.document.schema.groups[position],
            operation.get("set"),
            &GROUP_FIELD_CHECKS,
            "group.update",
        )?;
        let group_id = updated.id.clone();
        context.recorder.replace(
            context.document,
            move |document| &mut document.schema.groups[position],
            updated,
        );
        context.change.touch([group_id.as_str()]);
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `group.delete { id, members }`: `keep_members` or `delete_members`.
pub struct GroupDelete;

impl Operation for GroupDelete {
    fn name(&self) -> &'static str {
        "group.delete"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let members = match operation.get("members").and_then(Value::as_str) {
            Some("keep_members") => GroupMembers::Keep,
            Some("delete_members") => GroupMembers::Delete,
            _ => {
                return Err(CoreFailure::new(
                    ErrorCode::InvalidOp,
                    r#"group.delete: members must be "keep_members" or "delete_members""#,
                ));
            }
        };
        let position = require_group(context.document, operation.get("id"))?;
        delete_group(context, position, members)
    }
}

/// `group.move { id, index }`: reorders a group in the list of groups.
pub struct GroupMove;

impl Operation for GroupMove {
    fn name(&self) -> &'static str {
        "group.move"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let position = require_group(document, operation.get("id"))?;
        let largest = document.schema.groups.len() - 1;
        let target = operation
            .get("index")
            .filter(|target| is_whole_number(target))
            .and_then(Value::as_f64)
            .filter(|target| *target <= largest as f64)
            .ok_or_else(|| {
                CoreFailure::new(
                    ErrorCode::InvalidOp,
                    format!("group.move: index must be a whole number from 0 to {largest}"),
                )
            })? as usize;
        if position != target {
            let group = document.schema.groups[position].clone();
            context
                .recorder
                .remove_at(context.document, groups, position);
            context
                .recorder
                .insert_at(context.document, groups, target, group);
        }
        // Every group, so the change carries the new order of groups.
        let group_ids: Vec<Id> = context
            .document
            .schema
            .groups
            .iter()
            .map(|group| group.id.clone())
            .collect();
        context.change.touch(group_ids.iter().map(String::as_str));
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `group.set_members { id, member_ids }`: exactly these tables and notes are in the group.
pub struct GroupSetMembers;

impl Operation for GroupSetMembers {
    fn name(&self) -> &'static str {
        "group.set_members"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let position = require_group(context.document, operation.get("id"))?;
        let group_id = context.document.schema.groups[position].id.clone();
        let member_ids = require_members(context.document, operation.get("member_ids"))?;
        set_members(context, &group_id, &member_ids);
        context.change.touch([group_id.as_str()]);
        context.change.mark_schema_changed();
        Ok(())
    }
}
