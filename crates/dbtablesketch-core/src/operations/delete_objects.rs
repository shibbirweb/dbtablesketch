//! Deleting objects, shared by the `*.delete` operations and, later, `objects.delete`
//! (`delete-objects.ts` in the TypeScript core). Each delete also removes what depends on the
//! object (`09-core-interface.md`, Operations): a table's relationships and layout, a column's
//! index parts, relationships and sample data, a note's layout, a group's layout and, when asked,
//! its members. A schema's tables and enums move to the default schema; an enum that columns
//! still use is not deleted.

use serde_json::{Map, Value, json};

use super::OperationContext;
use super::enum_casts::{EnumTypeName, rename_enum_in_defaults};
use crate::document_lookup::{
    find_table_position, ids_in_table, owned_ids, require_check, require_column, require_enum,
    require_index, require_note, require_relationship, require_schema,
};
use crate::model::{
    ColumnType, Diagram, Group, Id, Index, IndexPart, Note, Records, Relationship, Table,
};
use crate::protocol::{CoreFailure, ErrorCode};

fn tables(document: &mut Diagram) -> &mut Vec<Table> {
    &mut document.schema.tables
}

fn relationships(document: &mut Diagram) -> &mut Vec<Relationship> {
    &mut document.schema.relationships
}

/// Removes the relationship at `position` and its layout entry.
pub fn remove_relationship(context: &mut OperationContext<'_>, position: usize) {
    let relationship = &context.document.schema.relationships[position];
    let touched: [Id; 3] = [
        relationship.id.clone(),
        relationship.from.table_id.clone(),
        relationship.to.table_id.clone(),
    ];
    context
        .recorder
        .remove_at(context.document, relationships, position);
    context.recorder.remove_entry(
        context.document,
        |document| &mut document.layout.relationships,
        &touched[0],
    );
    context.change.touch(touched.iter().map(String::as_str));
    context.change.mark_schema_changed();
}

/// Deletes the relationship an operation names (`deleteRelationship`).
pub fn delete_relationship(
    context: &mut OperationContext<'_>,
    relationship_id: Option<&Value>,
) -> Result<(), CoreFailure> {
    let position = require_relationship(context.document, relationship_id)?;
    remove_relationship(context, position);
    Ok(())
}

/// Removes the relationships that `uses` picks, last first so earlier positions stay valid.
fn remove_relationships_where(
    context: &mut OperationContext<'_>,
    uses: impl Fn(&Relationship) -> bool,
) {
    for position in (0..context.document.schema.relationships.len()).rev() {
        if uses(&context.document.schema.relationships[position]) {
            remove_relationship(context, position);
        }
    }
}

/// Deletes the table at `table_position` with its relationships and layout entry.
pub fn delete_table(context: &mut OperationContext<'_>, table_position: usize) {
    let table = &context.document.schema.tables[table_position];
    let table_id = table.id.clone();
    let touched = owned_ids(ids_in_table(table));
    let group_id = table.group_id.clone();
    remove_relationships_where(context, |relationship| {
        relationship.from.table_id == table_id || relationship.to.table_id == table_id
    });
    context.recorder.remove_entry(
        context.document,
        |document| &mut document.layout.tables,
        &table_id,
    );
    context
        .recorder
        .remove_at(context.document, tables, table_position);
    context.change.touch(touched.iter().map(String::as_str));
    context.change.touch(group_id.as_deref());
    context.change.mark_schema_changed();
}

/// Deletes a column with its relationships, its parts of indexes (an index left with none goes
/// too) and its sample data values.
pub fn delete_column(
    context: &mut OperationContext<'_>,
    column_id: Option<&Value>,
) -> Result<(), CoreFailure> {
    let place = require_column(context.document, column_id)?;
    let table_position = place.table_position;
    let column = place.column(context.document);
    let column_id = column.id.clone();
    let check_ids: Vec<Id> = column.checks.iter().map(|check| check.id.clone()).collect();
    let table_id = place.table(context.document).id.clone();
    remove_relationships_where(context, |relationship| {
        relationship.from.column_ids.contains(&column_id)
            || relationship.to.column_ids.contains(&column_id)
    });
    let index_count = context.document.schema.tables[table_position].indexes.len();
    for index_position in (0..index_count).rev() {
        let index = &context.document.schema.tables[table_position].indexes[index_position];
        let index_id = index.id.clone();
        let parts: Vec<IndexPart> = index
            .parts
            .iter()
            .filter(|part| !matches!(part, IndexPart::Column { column_id: part_column, .. } if *part_column == column_id))
            .cloned()
            .collect();
        if parts.is_empty() {
            context.recorder.remove_at(
                context.document,
                move |document| -> &mut Vec<Index> {
                    &mut document.schema.tables[table_position].indexes
                },
                index_position,
            );
            context.change.touch([index_id.as_str()]);
        } else if parts.len() != index.parts.len() {
            context.recorder.replace(
                context.document,
                move |document| {
                    &mut document.schema.tables[table_position].indexes[index_position].parts
                },
                parts,
            );
            context.change.touch([index_id.as_str()]);
        }
    }
    let records = &context.document.schema.tables[table_position].records;
    if let Some(records) = records
        && let Some(records_position) = records.columns.iter().position(|id| *id == column_id)
    {
        let filtered = Records {
            columns: without_position(&records.columns, records_position),
            rows: records
                .rows
                .iter()
                .map(|row| without_position(row, records_position))
                .collect(),
        };
        context.recorder.replace(
            context.document,
            move |document| &mut document.schema.tables[table_position].records,
            Some(filtered),
        );
    }
    context.recorder.remove_at(
        context.document,
        move |document| &mut document.schema.tables[table_position].columns,
        place.column_position,
    );
    context.change.touch([column_id.as_str()]);
    context.change.touch(check_ids.iter().map(String::as_str));
    context.change.touch([table_id.as_str()]);
    context.change.mark_schema_changed();
    Ok(())
}

/// Deletes an index (`deleteIndex`).
pub fn delete_index(
    context: &mut OperationContext<'_>,
    index_id: Option<&Value>,
) -> Result<(), CoreFailure> {
    let place = require_index(context.document, index_id)?;
    let table = &context.document.schema.tables[place.table_position];
    let touched = [
        table.indexes[place.index_position].id.clone(),
        table.id.clone(),
    ];
    let table_position = place.table_position;
    context.recorder.remove_at(
        context.document,
        move |document| -> &mut Vec<Index> { &mut document.schema.tables[table_position].indexes },
        place.index_position,
    );
    context.change.touch(touched.iter().map(String::as_str));
    context.change.mark_schema_changed();
    Ok(())
}

/// Deletes a table or column check (`deleteCheck`).
pub fn delete_check(
    context: &mut OperationContext<'_>,
    check_id: Option<&Value>,
) -> Result<(), CoreFailure> {
    let place = require_check(context.document, check_id)?;
    let checks = place.owner_checks();
    let check_id = checks(context.document)[place.check_position].id.clone();
    let touched = [
        check_id,
        place.owner_id(context.document).to_string(),
        context.document.schema.tables[place.table_position]
            .id
            .clone(),
    ];
    context
        .recorder
        .remove_at(context.document, checks, place.check_position);
    context.change.touch(touched.iter().map(String::as_str));
    context.change.mark_schema_changed();
    Ok(())
}

/// Deletes a schema; its tables and enums move to the dialect's default schema, and defaults that
/// cast to those enums lose the schema's name (`deleteSchema`).
pub fn delete_schema(
    context: &mut OperationContext<'_>,
    schema_id: Option<&Value>,
) -> Result<(), CoreFailure> {
    let schema_position = require_schema(context.document, schema_id)?;
    let schema_id = context.document.schema.schemas[schema_position].id.clone();
    let in_schema = |object_schema_id: &Option<Id>| object_schema_id.as_deref() == Some(&schema_id);
    let table_positions: Vec<usize> = (0..context.document.schema.tables.len())
        .filter(|&position| in_schema(&context.document.schema.tables[position].schema_id))
        .collect();
    let enum_positions: Vec<usize> = (0..context.document.schema.enums.len())
        .filter(|&position| in_schema(&context.document.schema.enums[position].schema_id))
        .collect();
    for &enum_position in &enum_positions {
        let schema = &context.document.schema;
        let named_enum = &schema.enums[enum_position];
        let enum_id = named_enum.id.clone();
        let before = EnumTypeName::of(named_enum, &schema.schemas);
        let after = EnumTypeName {
            schema_name: None,
            name: before.name.clone(),
        };
        rename_enum_in_defaults(context, &enum_id, &before, &after);
    }
    for table_position in table_positions {
        let table_id = context.document.schema.tables[table_position].id.clone();
        context.recorder.replace(
            context.document,
            move |document| &mut document.schema.tables[table_position].schema_id,
            None,
        );
        context.change.touch([table_id.as_str()]);
    }
    for enum_position in enum_positions {
        let enum_id = context.document.schema.enums[enum_position].id.clone();
        context.recorder.replace(
            context.document,
            move |document| &mut document.schema.enums[enum_position].schema_id,
            None,
        );
        context.change.touch([enum_id.as_str()]);
    }
    context.recorder.remove_at(
        context.document,
        |document| &mut document.schema.schemas,
        schema_position,
    );
    context.change.touch([schema_id.as_str()]);
    context.change.mark_schema_changed();
    Ok(())
}

/// Deletes an enum; refused with `conflict` while columns still use it (`deleteEnum`).
pub fn delete_enum(
    context: &mut OperationContext<'_>,
    enum_id: Option<&Value>,
) -> Result<(), CoreFailure> {
    let enum_position = require_enum(context.document, enum_id)?;
    let enum_id = context.document.schema.enums[enum_position].id.clone();
    let user_ids: Vec<&str> = context
        .document
        .schema
        .tables
        .iter()
        .flat_map(|table| &table.columns)
        .filter(|column| {
            matches!(&column.column_type, ColumnType::NamedEnum { enum_id: used, .. } if *used == enum_id)
        })
        .map(|column| column.id.as_str())
        .collect();
    if !user_ids.is_empty() {
        return Err(CoreFailure::with_details(
            ErrorCode::Conflict,
            format!("Enum {enum_id} is still used by {} columns", user_ids.len()),
            Map::from_iter([
                ("id".to_string(), json!(enum_id)),
                ("column_ids".to_string(), json!(user_ids)),
            ]),
        ));
    }
    context.recorder.remove_at(
        context.document,
        |document| &mut document.schema.enums,
        enum_position,
    );
    context.change.touch([enum_id.as_str()]);
    context.change.mark_schema_changed();
    Ok(())
}

fn notes(document: &mut Diagram) -> &mut Vec<Note> {
    &mut document.schema.notes
}

fn groups(document: &mut Diagram) -> &mut Vec<Group> {
    &mut document.schema.groups
}

/// Deletes a note with its layout entry (`deleteNote`). Notes are not part of the schema, so
/// the batch does not count as a schema change for it.
pub fn delete_note(
    context: &mut OperationContext<'_>,
    note_id: Option<&Value>,
) -> Result<(), CoreFailure> {
    let position = require_note(context.document, note_id)?;
    let note = &context.document.schema.notes[position];
    let note_id = note.id.clone();
    let group_id = note.group_id.clone();
    context
        .recorder
        .remove_at(context.document, notes, position);
    context.recorder.remove_entry(
        context.document,
        |document| &mut document.layout.notes,
        &note_id,
    );
    context.change.touch([note_id.as_str()]);
    context.change.touch(group_id.as_deref());
    Ok(())
}

/// What happens to a group's members when it is deleted (`group.delete`'s `members`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GroupMembers {
    /// The members stay and leave the group.
    Keep,
    /// The members are deleted with the group.
    Delete,
}

/// Deletes the group at `group_position` with its layout entry; its members leave the group,
/// or are deleted with it (`deleteGroup`).
pub fn delete_group(
    context: &mut OperationContext<'_>,
    group_position: usize,
    members: GroupMembers,
) -> Result<(), CoreFailure> {
    let group_id = context.document.schema.groups[group_position].id.clone();
    let is_member = |member_group_id: &Option<Id>| member_group_id.as_deref() == Some(&group_id);
    let member_table_ids: Vec<Id> = context
        .document
        .schema
        .tables
        .iter()
        .filter(|table| is_member(&table.group_id))
        .map(|table| table.id.clone())
        .collect();
    let member_note_ids: Vec<Id> = context
        .document
        .schema
        .notes
        .iter()
        .filter(|note| is_member(&note.group_id))
        .map(|note| note.id.clone())
        .collect();
    for table_id in &member_table_ids {
        let Some(table_position) = find_table_position(context.document, table_id) else {
            continue;
        };
        match members {
            GroupMembers::Delete => delete_table(context, table_position),
            GroupMembers::Keep => {
                context.recorder.replace(
                    context.document,
                    move |document| &mut document.schema.tables[table_position].group_id,
                    None,
                );
                context.change.touch([table_id.as_str()]);
            }
        }
    }
    for note_id in &member_note_ids {
        match members {
            GroupMembers::Delete => delete_note(context, Some(&json!(note_id)))?,
            GroupMembers::Keep => {
                let Some(note_position) = context
                    .document
                    .schema
                    .notes
                    .iter()
                    .position(|note| note.id == *note_id)
                else {
                    continue;
                };
                context.recorder.replace(
                    context.document,
                    move |document| &mut document.schema.notes[note_position].group_id,
                    None,
                );
                context.change.touch([note_id.as_str()]);
            }
        }
    }
    context.recorder.remove_entry(
        context.document,
        |document| &mut document.layout.groups,
        &group_id,
    );
    context
        .recorder
        .remove_at(context.document, groups, group_position);
    context.change.touch([group_id.as_str()]);
    context.change.mark_schema_changed();
    Ok(())
}

/// The values without the one at `position`.
fn without_position<Item: Clone>(values: &[Item], position: usize) -> Vec<Item> {
    values
        .iter()
        .enumerate()
        .filter(|(value_position, _)| *value_position != position)
        .map(|(_, value)| value.clone())
        .collect()
}
