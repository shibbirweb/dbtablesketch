// Column operations. Deleting a column removes its index parts (and indexes left with none), the
// relationships that use it and its sample data values (09-core-interface.md, Operations).
import { CoreFailure } from "../core-failure";
import { buildColumn } from "../defaults";
import {
  requireColumn,
  requireEnumReference,
  requireTable,
  requireUnusedIds,
} from "../document-lookup";
import { applyFieldChanges, columnFieldChecks, isWholeNumber } from "../field-checks";
import { settledNewIdentity, settleUpdatedIdentity } from "../identity-columns";
import { renameColumnInChecks } from "./check-expressions";
import type { OperationHandlers } from "./operation-context";
import { deleteColumn } from "./delete-objects";
import { requireNoOtherPrimaryKey } from "./index-operations";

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
    const built = buildColumn(
      operation.column,
      "column.add",
      document.settings.default_column_type,
    );
    requireUnusedIds(document, [built.id, ...built.checks.map((check) => check.id)]);
    requireEnumReference(document, built);
    const column = settledNewIdentity(table, built, document.dialect);
    const position =
      operation.index === undefined
        ? table.columns.length
        : requireListPosition(operation.index, table.columns.length, "column.add");
    recorder.insertAt(table.columns, position, column);
    change.touch(column.id, table.id);
    change.markSchemaChanged();
  },
  "column.update": (operation, context) => {
    const { document, recorder, change } = context;
    const { table, column } = requireColumn(document, operation.id);
    if (operation.set?.primary_key === true && !column.primary_key) {
      requireNoOtherPrimaryKey(table, { columnId: column.id });
    }
    const before = { ...column };
    applyFieldChanges(column, operation.set, columnFieldChecks, recorder, "column.update");
    requireEnumReference(document, column);
    settleUpdatedIdentity(table, before, column, operation.set, document.dialect, recorder);
    change.touch(column.id, table.id);
    // A new name is written in the table's checks too (CO-20.6).
    renameColumnInChecks(context, table, column, before.name);
    change.markSchemaChanged();
  },
  "column.delete": (operation, context) => {
    deleteColumn(context, operation.id);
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
