//! Index and check constraint operations (`index-operations.ts` in the TypeScript core). Index
//! parts name columns of the index's own table; a check belongs to a table or to one of its
//! columns (`parent_id`).

use serde_json::{Map, Value, json};

use super::delete_objects::{delete_check, delete_index};
use super::primary_key::{PrimaryKeyException, require_no_other_primary_key};
use super::{Operation, OperationContext};
use crate::document_lookup::{
    CheckOwner, CheckPlace, require_check, require_index, require_table, require_unused_ids,
};
use crate::field_checks::{
    CHECK_FIELD_CHECKS, INDEX_FIELD_CHECKS, is_check, is_index, is_whole_number, with_field_changes,
};
use crate::model::{Check, Diagram, Index, IndexKind, IndexPart, Table};
use crate::protocol::{CoreFailure, ErrorCode, javascript_text};

/// The indexes of the table at `table_position`, for the recorder.
fn indexes_of(table_position: usize) -> impl Fn(&mut Diagram) -> &mut Vec<Index> {
    move |document| &mut document.schema.tables[table_position].indexes
}

/// Fails with `not_found` when an index part names a column the table does not have
/// (`requireOwnColumns`).
fn require_own_columns(table: &Table, index: &Index, place: &str) -> Result<(), CoreFailure> {
    for part in &index.parts {
        if let IndexPart::Column { column_id, .. } = part
            && !table.columns.iter().any(|column| column.id == *column_id)
        {
            return Err(CoreFailure::with_details(
                ErrorCode::NotFound,
                format!("{place}: column {column_id} is not in table {}", table.id),
                Map::from_iter([("id".to_string(), json!(column_id))]),
            ));
        }
    }
    Ok(())
}

/// `index.add { table_id, index }`.
pub struct IndexAdd;

impl Operation for IndexAdd {
    fn name(&self) -> &'static str {
        "index.add"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let table_position = require_table(document, operation.get("table_id"))?;
        let invalid = || {
            CoreFailure::new(
                ErrorCode::InvalidOp,
                "index.add: the index is missing fields or has invalid ones",
            )
        };
        let given = operation.get("index").filter(|given| is_index(given));
        let index: Index = given
            .and_then(|given| serde_json::from_value(given.clone()).ok())
            .ok_or_else(invalid)?;
        require_unused_ids(document, [index.id.as_str()])?;
        let table = &document.schema.tables[table_position];
        require_own_columns(table, &index, "index.add")?;
        if index.kind == IndexKind::Primary {
            require_no_other_primary_key(table, PrimaryKeyException::default())?;
        }
        let touched = [index.id.clone(), table.id.clone()];
        let end = table.indexes.len();
        context
            .recorder
            .insert_at(context.document, indexes_of(table_position), end, index);
        context.change.touch(touched.iter().map(String::as_str));
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `index.update { id, set }`.
pub struct IndexUpdate;

impl Operation for IndexUpdate {
    fn name(&self) -> &'static str {
        "index.update"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let place = require_index(document, operation.get("id"))?;
        let table = &document.schema.tables[place.table_position];
        let index = &table.indexes[place.index_position];
        let fields = operation.get("set");
        let sets_primary = fields.and_then(|fields| fields.get("kind")) == Some(&json!("primary"));
        if sets_primary && index.kind != IndexKind::Primary {
            require_no_other_primary_key(
                table,
                PrimaryKeyException {
                    index_id: Some(&index.id),
                    ..PrimaryKeyException::default()
                },
            )?;
        }
        let updated = with_field_changes(index, fields, &INDEX_FIELD_CHECKS, "index.update")?;
        require_own_columns(table, &updated, "index.update")?;
        let touched = [index.id.clone(), table.id.clone()];
        let index_position = place.index_position;
        context.recorder.replace(
            context.document,
            move |document| &mut indexes_of(place.table_position)(document)[index_position],
            updated,
        );
        context.change.touch(touched.iter().map(String::as_str));
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `index.delete { id }`.
pub struct IndexDelete;

impl Operation for IndexDelete {
    fn name(&self) -> &'static str {
        "index.delete"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        delete_index(context, operation.get("id"))
    }
}

/// `index.move { id, index }`: reorders an index within its table.
pub struct IndexMove;

impl Operation for IndexMove {
    fn name(&self) -> &'static str {
        "index.move"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let place = require_index(document, operation.get("id"))?;
        let table = &document.schema.tables[place.table_position];
        let largest = table.indexes.len() - 1;
        let target = operation
            .get("index")
            .filter(|target| is_whole_number(target))
            .and_then(Value::as_f64)
            .filter(|target| *target <= largest as f64)
            .ok_or_else(|| {
                CoreFailure::new(
                    ErrorCode::InvalidOp,
                    format!("index.move: index must be from 0 to {largest}"),
                )
            })? as usize;
        let index = table.indexes[place.index_position].clone();
        let touched = [index.id.clone(), table.id.clone()];
        context.recorder.remove_at(
            context.document,
            indexes_of(place.table_position),
            place.index_position,
        );
        context.recorder.insert_at(
            context.document,
            indexes_of(place.table_position),
            target,
            index,
        );
        context.change.touch(touched.iter().map(String::as_str));
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// The table or column an id names, as a check's future place (its position is the end of the
/// owner's checks).
fn find_check_owner(document: &Diagram, parent_id: &str) -> Option<CheckPlace> {
    document
        .schema
        .tables
        .iter()
        .enumerate()
        .find_map(|(table_position, table)| {
            let owner = if table.id == parent_id {
                CheckOwner::Table
            } else {
                let column_position = table
                    .columns
                    .iter()
                    .position(|column| column.id == parent_id)?;
                CheckOwner::Column(column_position)
            };
            let check_count = match owner {
                CheckOwner::Table => table.checks.len(),
                CheckOwner::Column(column_position) => table.columns[column_position].checks.len(),
            };
            Some(CheckPlace {
                table_position,
                owner,
                check_position: check_count,
            })
        })
}

/// `check.add { parent_id, check }`: a check on a table or on one of its columns.
pub struct CheckAdd;

impl Operation for CheckAdd {
    fn name(&self) -> &'static str {
        "check.add"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &*context.document;
        let check: Check = operation
            .get("check")
            .filter(|given| is_check(given))
            .and_then(|given| serde_json::from_value(given.clone()).ok())
            .ok_or_else(|| {
                CoreFailure::new(
                    ErrorCode::InvalidOp,
                    "check.add: the check needs id, name and expression",
                )
            })?;
        require_unused_ids(document, [check.id.as_str()])?;
        let parent_id = operation.get("parent_id");
        let Some(place) = parent_id
            .and_then(Value::as_str)
            .and_then(|parent_id| find_check_owner(document, parent_id))
        else {
            let mut details = Map::new();
            if let Some(parent_id) = parent_id {
                details.insert("id".to_string(), parent_id.clone());
            }
            return Err(CoreFailure::with_details(
                ErrorCode::NotFound,
                format!("No table or column has id {}", javascript_text(parent_id)),
                details,
            ));
        };
        let touched = [
            check.id.clone(),
            place.owner_id(document).to_string(),
            document.schema.tables[place.table_position].id.clone(),
        ];
        context.recorder.insert_at(
            context.document,
            place.owner_checks(),
            place.check_position,
            check,
        );
        context.change.touch(touched.iter().map(String::as_str));
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `check.update { id, set }`.
pub struct CheckUpdate;

impl Operation for CheckUpdate {
    fn name(&self) -> &'static str {
        "check.update"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let document = &mut *context.document;
        let place = require_check(document, operation.get("id"))?;
        let checks = place.owner_checks();
        let check = &checks(document)[place.check_position];
        let updated = with_field_changes(
            check,
            operation.get("set"),
            &CHECK_FIELD_CHECKS,
            "check.update",
        )?;
        let touched = [
            updated.id.clone(),
            place.owner_id(document).to_string(),
            document.schema.tables[place.table_position].id.clone(),
        ];
        let check_position = place.check_position;
        context.recorder.replace(
            context.document,
            move |document| &mut checks(document)[check_position],
            updated,
        );
        context.change.touch(touched.iter().map(String::as_str));
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `check.delete { id }`.
pub struct CheckDelete;

impl Operation for CheckDelete {
    fn name(&self) -> &'static str {
        "check.delete"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        delete_check(context, operation.get("id"))
    }
}
