// Sample data operations (06-data-model.md, Records): the whole table's rows, or single cells.
// Records name columns of their own table, and every row has one value per column.
import type { Records, Table } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { requireTable } from "../document-lookup";
import { isRecords, isWholeNumber, isRecord, orNull, type FieldCheck } from "../field-checks";
import type { OperationHandlers } from "./operation-context";

function requireRecordsFitTable(table: Table, records: Records): void {
  for (const columnId of records.columns) {
    if (!table.columns.some((column) => column.id === columnId)) {
      throw new CoreFailure("not_found", `Column ${columnId} is not in table ${table.id}`, {
        id: columnId,
      });
    }
  }
  if (new Set(records.columns).size !== records.columns.length) {
    throw new CoreFailure("invalid_op", "records name a column more than once");
  }
  records.rows.forEach((row, position) => {
    if (row.length !== records.columns.length) {
      throw new CoreFailure(
        "invalid_op",
        `Row ${position} has ${row.length} values for ${records.columns.length} columns`,
        {
          row: position,
        },
      );
    }
  });
}

const isRecordValue: FieldCheck = (value) => isRecords({ columns: ["x"], rows: [[value]] });

export const recordsOperations: OperationHandlers = {
  "records.set": (operation, { document, recorder, change }) => {
    const table = requireTable(document, operation.table_id);
    if (!orNull(isRecords)(operation.records)) {
      throw new CoreFailure("invalid_op", "records.set: records must be { columns, rows } or null");
    }
    const records = operation.records === null ? null : structuredClone(operation.records);
    if (records) {
      requireRecordsFitTable(table, records);
    }
    recorder.setField(table, "records", records);
    change.touch(table.id);
    change.markSchemaChanged();
  },
  "records.update_cells": (operation, { document, recorder, change }) => {
    const table = requireTable(document, operation.table_id);
    const records = table.records;
    if (!records) {
      throw new CoreFailure("invalid_op", `Table ${table.id} has no sample data to change`);
    }
    if (!Array.isArray(operation.cells)) {
      throw new CoreFailure("invalid_op", "records.update_cells: cells must be a list");
    }
    for (const cell of operation.cells) {
      if (!isRecord(cell) || !isWholeNumber(cell.row) || !isRecordValue(cell.value)) {
        throw new CoreFailure(
          "invalid_op",
          "records.update_cells: every cell needs a row, a column_id and a value",
        );
      }
      const row = records.rows[cell.row as number];
      const columnPosition = records.columns.indexOf(cell.column_id as string);
      if (!row) {
        throw new CoreFailure("not_found", `Row ${String(cell.row)} does not exist`, {
          row: cell.row,
        });
      }
      if (columnPosition < 0) {
        throw new CoreFailure("not_found", `Column ${String(cell.column_id)} has no sample data`, {
          id: cell.column_id,
        });
      }
      recorder.setField(row, columnPosition, structuredClone(cell.value) as (typeof row)[number]);
    }
    change.touch(table.id);
    change.markSchemaChanged();
  },
};
