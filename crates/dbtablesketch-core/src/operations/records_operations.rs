//! Sample data operations (`06-data-model.md`, Records; `records-operations.ts` in the
//! TypeScript core): the whole table's rows, or single cells. Records name columns of their own
//! table, and every row has one value per column.

use std::collections::HashSet;

use serde_json::{Map, Value, json};

use super::{Operation, OperationContext};
use crate::document_lookup::require_table;
use crate::field_checks::{is_record_value, is_records, is_whole_number};
use crate::model::{RecordValue, Records, Table};
use crate::protocol::{CoreFailure, ErrorCode, javascript_text};

/// Fails when the records name a column the table does not have, name a column twice or have a
/// row without one value per column (`requireRecordsFitTable`).
fn require_records_fit_table(table: &Table, records: &Records) -> Result<(), CoreFailure> {
    for column_id in &records.columns {
        if !table.columns.iter().any(|column| column.id == *column_id) {
            return Err(CoreFailure::with_details(
                ErrorCode::NotFound,
                format!("Column {column_id} is not in table {}", table.id),
                Map::from_iter([("id".to_string(), json!(column_id))]),
            ));
        }
    }
    let distinct: HashSet<&str> = records.columns.iter().map(String::as_str).collect();
    if distinct.len() != records.columns.len() {
        return Err(CoreFailure::new(
            ErrorCode::InvalidOp,
            "records name a column more than once",
        ));
    }
    for (position, row) in records.rows.iter().enumerate() {
        if row.len() != records.columns.len() {
            return Err(CoreFailure::with_details(
                ErrorCode::InvalidOp,
                format!(
                    "Row {position} has {} values for {} columns",
                    row.len(),
                    records.columns.len()
                ),
                Map::from_iter([("row".to_string(), json!(position))]),
            ));
        }
    }
    Ok(())
}

/// `records.set { table_id, records }`: the table's sample data, or `null` for none.
pub struct RecordsSet;

impl Operation for RecordsSet {
    fn name(&self) -> &'static str {
        "records.set"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let table_position = require_table(context.document, operation.get("table_id"))?;
        let invalid = || {
            CoreFailure::new(
                ErrorCode::InvalidOp,
                "records.set: records must be { columns, rows } or null",
            )
        };
        let records = match operation.get("records") {
            Some(Value::Null) => None,
            Some(records) if is_records(records) => {
                Some(serde_json::from_value::<Records>(records.clone()).map_err(|_| invalid())?)
            }
            _ => return Err(invalid()),
        };
        let table = &context.document.schema.tables[table_position];
        if let Some(records) = &records {
            require_records_fit_table(table, records)?;
        }
        let table_id = table.id.clone();
        context.recorder.replace(
            context.document,
            move |document| &mut document.schema.tables[table_position].records,
            records,
        );
        context.change.touch([table_id.as_str()]);
        context.change.mark_schema_changed();
        Ok(())
    }
}

/// `records.update_cells { table_id, cells: [{ row, column_id, value }] }`.
pub struct RecordsUpdateCells;

impl Operation for RecordsUpdateCells {
    fn name(&self) -> &'static str {
        "records.update_cells"
    }

    fn apply(
        &self,
        operation: &Map<String, Value>,
        context: &mut OperationContext<'_>,
    ) -> Result<(), CoreFailure> {
        let table_position = require_table(context.document, operation.get("table_id"))?;
        let table = &context.document.schema.tables[table_position];
        let table_id = table.id.clone();
        let Some(records) = &table.records else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                format!("Table {table_id} has no sample data to change"),
            ));
        };
        let (row_count, record_columns) = (records.rows.len(), records.columns.clone());
        let Some(cells) = operation.get("cells").and_then(Value::as_array) else {
            return Err(CoreFailure::new(
                ErrorCode::InvalidOp,
                "records.update_cells: cells must be a list",
            ));
        };
        for cell in cells {
            let row = cell.get("row").filter(|row| is_whole_number(row));
            let value = cell.get("value").filter(|value| is_record_value(value));
            let (Some(row), Some(value), true) = (row, value, cell.is_object()) else {
                return Err(CoreFailure::new(
                    ErrorCode::InvalidOp,
                    "records.update_cells: every cell needs a row, a column_id and a value",
                ));
            };
            let row_position = row
                .as_f64()
                .map(|row| row as usize)
                .filter(|row_position| *row_position < row_count)
                .ok_or_else(|| {
                    CoreFailure::with_details(
                        ErrorCode::NotFound,
                        format!("Row {} does not exist", javascript_text(Some(row))),
                        Map::from_iter([("row".to_string(), row.clone())]),
                    )
                })?;
            let column_id = cell.get("column_id");
            let column_position = column_id
                .and_then(Value::as_str)
                .and_then(|column_id| record_columns.iter().position(|id| id == column_id))
                .ok_or_else(|| {
                    let details = column_id
                        .map(|column_id| ("id".to_string(), column_id.clone()))
                        .into_iter()
                        .collect();
                    CoreFailure::with_details(
                        ErrorCode::NotFound,
                        format!("Column {} has no sample data", javascript_text(column_id)),
                        details,
                    )
                })?;
            let value: RecordValue = serde_json::from_value(value.clone()).map_err(|_| {
                CoreFailure::new(
                    ErrorCode::InvalidOp,
                    "records.update_cells: every cell needs a row, a column_id and a value",
                )
            })?;
            context.recorder.replace(
                context.document,
                move |document| {
                    &mut document.schema.tables[table_position]
                        .records
                        .as_mut()
                        .expect("the table's records stay while its cells change")
                        .rows[row_position][column_position]
                },
                value,
            );
        }
        context.change.touch([table_id.as_str()]);
        context.change.mark_schema_changed();
        Ok(())
    }
}
