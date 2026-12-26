// Table operations. Deleting a table removes its relationships and layout entries
// (09-core-interface.md, Operations).
import { nextTableColor, type Diagram, type Id, type Table } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { buildTable, defaultTableWidth } from "../defaults";
import {
  requireEnumReference,
  requireGroupReference,
  requireSchemaReference,
  requireTable,
  requireUnusedIds,
} from "../document-lookup";
import {
  applyFieldChanges,
  isFiniteNumber,
  isNonEmptyText,
  isRecord,
  tableFieldChecks,
} from "../field-checks";
import { withCompleteIdentity } from "../identity-columns";
import { nameKey } from "../validation/validation-rule";
import type { OperationHandlers } from "./operation-context";
import { deleteTable, idsInTable } from "./delete-objects";

/** A duplicate without a position lands this far right of and below its source. */
const duplicateOffset = 40;

/** The name itself when free in its schema, otherwise `<name>_copy`, `<name>_copy_2`, ... (SE-03.1) */
export function uniqueTableName(document: Diagram, schemaId: Id | null, name: string): string {
  const taken = new Set(
    document.schema.tables
      .filter((table) => table.schema_id === schemaId)
      .map((table) => nameKey(table.name)),
  );
  return freeCopyName(taken, name);
}

/** The name itself when its key is not in `taken`, otherwise `<name>_copy`, `<name>_copy_2`, ... */
export function freeCopyName(taken: ReadonlySet<string>, name: string): string {
  if (!taken.has(nameKey(name))) {
    return name;
  }
  for (let attempt = 1; ; attempt++) {
    const candidate = `${name}_copy${attempt === 1 ? "" : `_${attempt}`}`;
    if (!taken.has(nameKey(candidate))) {
      return candidate;
    }
  }
}

/** Always a copy's name: `<name>_copy`, then `<name>_copy_2`, ... (SE-03.1, a paste in the editor). */
export function copyTableName(document: Diagram, schemaId: Id | null, name: string): string {
  return uniqueTableName(document, schemaId, `${name}_copy`) === `${name}_copy`
    ? `${name}_copy`
    : nextCopyName(document, schemaId, name);
}

function nextCopyName(document: Diagram, schemaId: Id | null, name: string): string {
  const taken = new Set(
    document.schema.tables
      .filter((table) => table.schema_id === schemaId)
      .map((table) => nameKey(table.name)),
  );
  for (let attempt = 2; ; attempt++) {
    const candidate = `${name}_copy_${attempt}`;
    if (!taken.has(nameKey(candidate))) {
      return candidate;
    }
  }
}

export function requirePosition(value: unknown, where: string): { x: number; y: number } | null {
  if (value === undefined) {
    return null;
  }
  if (!isRecord(value) || !isFiniteNumber(value.x) || !isFiniteNumber(value.y)) {
    throw new CoreFailure("invalid_op", `${where}: position needs finite x and y`);
  }
  return { x: value.x as number, y: value.y as number };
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
    const table = buildTable(operation.table, "table.add", document.settings.default_column_type);
    table.columns = table.columns.map((column) => withCompleteIdentity(column, document.dialect));
    // A new table without a color takes the diagram's default table color (TB-04.3, DM-05).
    if (!("color" in (operation.table as object))) {
      const defaultColor = document.settings.default_table_color;
      table.color =
        defaultColor === "auto"
          ? nextTableColor(document.schema.tables.map((existing) => existing.color))
          : defaultColor;
    }
    const position = requirePosition(operation.position, "table.add") ?? { x: 0, y: 0 };
    requireUnusedIds(document, idsInTable(table));
    requireTableReferences(document, table, "table.add");
    const tables = document.schema.tables;
    recorder.insertAt(tables, tables.length, table);
    recorder.setField(document.layout.tables, table.id, {
      ...position,
      width: defaultTableWidth,
      collapsed: false,
      locked: false,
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
  "table.duplicate": (operation, { document, recorder, change }) => {
    const source = requireTable(document, operation.id);
    if (!isRecord(operation.id_map)) {
      throw new CoreFailure(
        "invalid_op",
        "table.duplicate needs id_map from every column, index and check id to a new id",
      );
    }
    const idMap = operation.id_map as Record<Id, unknown>;
    const newIdFor = (oldId: Id): Id => {
      const newId = idMap[oldId];
      if (!isNonEmptyText(newId)) {
        throw new CoreFailure("invalid_op", `table.duplicate: id_map has no new id for ${oldId}`, {
          id: oldId,
        });
      }
      return newId as Id;
    };
    if (!isNonEmptyText(operation.new_id)) {
      throw new CoreFailure("invalid_op", "table.duplicate needs new_id");
    }
    const copy: Table = {
      ...structuredClone(source),
      id: operation.new_id,
      name: uniqueTableName(document, source.schema_id, source.name),
      columns: source.columns.map((column) => ({
        ...structuredClone(column),
        id: newIdFor(column.id),
        checks: column.checks.map((check) => ({ ...check, id: newIdFor(check.id) })),
      })),
      indexes: source.indexes.map((index) => ({
        ...structuredClone(index),
        id: newIdFor(index.id),
        parts: index.parts.map((part) =>
          "column_id" in part ? { ...part, column_id: newIdFor(part.column_id) } : { ...part },
        ),
      })),
      checks: source.checks.map((check) => ({ ...check, id: newIdFor(check.id) })),
      records: source.records
        ? {
            columns: source.records.columns.map(newIdFor),
            rows: structuredClone(source.records.rows),
          }
        : null,
    };
    requireUnusedIds(document, idsInTable(copy));
    const sourceLayout = document.layout.tables[source.id] ?? {
      x: 0,
      y: 0,
      width: defaultTableWidth,
      collapsed: false,
      locked: false,
    };
    const position = requirePosition(operation.position, "table.duplicate") ?? {
      x: sourceLayout.x + duplicateOffset,
      y: sourceLayout.y + duplicateOffset,
    };
    recorder.insertAt(document.schema.tables, document.schema.tables.length, copy);
    // A copy is never locked (TB-14.1), whatever its source.
    recorder.setField(document.layout.tables, copy.id, {
      ...sourceLayout,
      ...position,
      locked: false,
    });
    change.touch(...idsInTable(copy));
    if (copy.group_id) {
      change.touch(copy.group_id);
    }
    change.markSchemaChanged();
  },
  "table.delete": (operation, context) => {
    deleteTable(context, requireTable(context.document, operation.id));
  },
};
