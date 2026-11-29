// Table operations. Deleting a table removes its relationships and layout entries
// (09-core-interface.md, Operations).
import type { Diagram, Id, Table } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { buildTable, defaultTableWidth } from "../defaults";
import {
  requireEnumReference,
  requireGroupReference,
  requireSchemaReference,
  requireTable,
  requireUnusedIds,
} from "../document-lookup";
import { applyFieldChanges, isFiniteNumber, isRecord, tableFieldChecks } from "../field-checks";
import type { OperationHandlers } from "./operation-context";
import { removeRelationship } from "./relationship-operations";

export function requirePosition(value: unknown, where: string): { x: number; y: number } | null {
  if (value === undefined) {
    return null;
  }
  if (!isRecord(value) || !isFiniteNumber(value.x) || !isFiniteNumber(value.y)) {
    throw new CoreFailure("invalid_op", `${where}: position needs finite x and y`);
  }
  return { x: value.x as number, y: value.y as number };
}

/** Every id a table holds: itself, its columns, indexes and checks. */
export function idsInTable(table: Table): Id[] {
  return [
    table.id,
    ...table.columns.flatMap((column) => [column.id, ...column.checks.map((check) => check.id)]),
    ...table.indexes.map((index) => index.id),
    ...table.checks.map((check) => check.id),
  ];
}

/** Index parts and records of a new table may only name the table's own columns. */
function requireOwnColumnReferences(table: Table, where: string): void {
  const columnIds = new Set(table.columns.map((column) => column.id));
  for (const index of table.indexes) {
    for (const part of index.parts) {
      if ("column_id" in part && !columnIds.has(part.column_id)) {
        throw new CoreFailure(
          "invalid_op",
          `${where}: index ${index.id} names a column the table does not have`,
          {
            id: part.column_id,
          },
        );
      }
    }
  }
  for (const columnId of table.records?.columns ?? []) {
    if (!columnIds.has(columnId)) {
      throw new CoreFailure(
        "invalid_op",
        `${where}: records name a column the table does not have`,
        {
          id: columnId,
        },
      );
    }
  }
}

function requireTableReferences(document: Diagram, table: Table, where: string): void {
  requireSchemaReference(document, table.schema_id);
  requireGroupReference(document, table.group_id);
  for (const column of table.columns) {
    requireEnumReference(document, column);
  }
  requireOwnColumnReferences(table, where);
}

export const tableOperations: OperationHandlers = {
  "table.add": (operation, { document, recorder, change }) => {
    const table = buildTable(operation.table, "table.add");
    const position = requirePosition(operation.position, "table.add") ?? { x: 0, y: 0 };
    requireUnusedIds(document, idsInTable(table));
    requireTableReferences(document, table, "table.add");
    const tables = document.schema.tables;
    recorder.insertAt(tables, tables.length, table);
    recorder.setField(document.layout.tables, table.id, {
      ...position,
      width: defaultTableWidth,
      collapsed: false,
    });
    change.touch(...idsInTable(table));
    if (table.group_id) {
      change.touch(table.group_id);
    }
    change.markSchemaChanged();
  },
  "table.update": (operation, { document, recorder, change }) => {
    const table = requireTable(document, operation.id);
    applyFieldChanges(table, operation.set, tableFieldChecks, recorder, "table.update");
    requireSchemaReference(document, table.schema_id);
    change.touch(table.id);
    change.markSchemaChanged();
  },
  "table.delete": (operation, context) => {
    const { document, recorder, change } = context;
    const table = requireTable(document, operation.id);
    const relationships = document.schema.relationships;
    for (let position = relationships.length - 1; position >= 0; position--) {
      const relationship = relationships[position]!;
      if (relationship.from.table_id === table.id || relationship.to.table_id === table.id) {
        removeRelationship(context, position);
      }
    }
    recorder.deleteEntry(document.layout.tables, table.id);
    recorder.removeAt(document.schema.tables, document.schema.tables.indexOf(table));
    change.touch(...idsInTable(table));
    if (table.group_id) {
      change.touch(table.group_id);
    }
    change.markSchemaChanged();
  },
};
