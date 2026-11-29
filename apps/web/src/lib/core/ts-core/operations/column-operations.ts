// Column operations. Deleting a column removes its index parts (and indexes left with none), the
// relationships that use it and its sample data values (09-core-interface.md, Operations).
import type { Id } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { buildColumn } from "../defaults";
import {
  requireColumn,
  requireEnumReference,
  requireTable,
  requireUnusedIds,
} from "../document-lookup";
import { applyFieldChanges, columnFieldChecks, isWholeNumber } from "../field-checks";
import type { OperationHandlers } from "./operation-context";
import { removeRelationship } from "./relationship-operations";

function requireListPosition(value: unknown, largest: number, where: string): number {
  if (!isWholeNumber(value) || (value as number) > largest) {
    throw new CoreFailure(
      "invalid_op",
      `${where}: index must be a whole number from 0 to ${largest}`,
      {
        index: value,
      },
    );
  }
  return value as number;
}

export const columnOperations: OperationHandlers = {
  "column.add": (operation, { document, recorder, change }) => {
    const table = requireTable(document, operation.table_id);
    const column = buildColumn(operation.column, "column.add");
    requireUnusedIds(document, [column.id, ...column.checks.map((check) => check.id)]);
    requireEnumReference(document, column);
    const position =
      operation.index === undefined
        ? table.columns.length
        : requireListPosition(operation.index, table.columns.length, "column.add");
    recorder.insertAt(table.columns, position, column);
    change.touch(column.id, table.id);
    change.markSchemaChanged();
  },
  "column.update": (operation, { document, recorder, change }) => {
    const { table, column } = requireColumn(document, operation.id);
    applyFieldChanges(column, operation.set, columnFieldChecks, recorder, "column.update");
    requireEnumReference(document, column);
    change.touch(column.id, table.id);
    change.markSchemaChanged();
  },
  "column.delete": (operation, context) => {
    const { document, recorder, change } = context;
    const { table, column, position } = requireColumn(document, operation.id);
    const relationships = document.schema.relationships;
    for (let candidate = relationships.length - 1; candidate >= 0; candidate--) {
      const relationship = relationships[candidate]!;
      if (
        relationship.from.column_ids.includes(column.id) ||
        relationship.to.column_ids.includes(column.id)
      ) {
        removeRelationship(context, candidate);
      }
    }
    for (let candidate = table.indexes.length - 1; candidate >= 0; candidate--) {
      const index = table.indexes[candidate]!;
      const parts = index.parts.filter(
        (part) => !("column_id" in part) || part.column_id !== column.id,
      );
      if (parts.length === 0) {
        recorder.removeAt(table.indexes, candidate);
        change.touch(index.id);
      } else if (parts.length !== index.parts.length) {
        recorder.setField(index, "parts", parts);
        change.touch(index.id);
      }
    }
    const records = table.records;
    const recordsPosition = records?.columns.indexOf(column.id) ?? -1;
    if (records && recordsPosition >= 0) {
      const keep = (_value: unknown, valuePosition: number) => valuePosition !== recordsPosition;
      recorder.setField(table, "records", {
        columns: records.columns.filter(keep),
        rows: records.rows.map((row) => row.filter(keep)),
      });
    }
    recorder.removeAt(table.columns, position);
    const removedIds: Id[] = [column.id, ...column.checks.map((check) => check.id)];
    change.touch(...removedIds, table.id);
    change.markSchemaChanged();
  },
  "column.move": (operation, { document, recorder, change }) => {
    const { table, position } = requireColumn(document, operation.id);
    const target = requireListPosition(operation.index, table.columns.length - 1, "column.move");
    const column = recorder.removeAt(table.columns, position);
    recorder.insertAt(table.columns, target, column);
    change.touch(column.id, table.id);
    change.markSchemaChanged();
  },
};
