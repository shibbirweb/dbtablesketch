// The key type of a column (CO-02.1) and the canonical key rule (CO-02.3, 06-data-model.md,
// Column): a single-column primary key or unique constraint is a column flag, and Index is a
// one-column entry in `table.indexes`. Composite keys and indexes are index entries too, so they
// do not show as a column's key type.
import type { Column, Id, Index, Operation, Table } from "@dbtablesketch/core-protocol";

export type ColumnKeyType = "primary" | "unique" | "index" | "none";

export const columnKeyTypes: ColumnKeyType[] = ["primary", "unique", "index", "none"];

/** The plain index on this column alone, which the Index key type stands for. */
export function singleColumnIndex(table: Table, column: Column): Index | undefined {
  return table.indexes.find(
    (index) =>
      index.kind === "index" &&
      index.parts.length === 1 &&
      "column_id" in index.parts[0]! &&
      index.parts[0].column_id === column.id,
  );
}

export function columnKeyType(table: Table, column: Column): ColumnKeyType {
  if (column.primary_key) {
    return "primary";
  }
  if (column.unique) {
    return "unique";
  }
  return singleColumnIndex(table, column) ? "index" : "none";
}

/**
 * The operations that give a column a key type, as one batch. A primary key is not nullable, and
 * it moves from any other column that had it, since a column flag is a single-column key.
 */
export function keyTypeOperations(
  table: Table,
  column: Column,
  keyType: ColumnKeyType,
  newIndexId: () => Id,
): Operation[] {
  const operations: Operation[] = [];
  const wantsPrimary = keyType === "primary";
  const wantsUnique = keyType === "unique";
  if (wantsPrimary) {
    for (const other of table.columns) {
      if (other.id !== column.id && other.primary_key) {
        operations.push({ op: "column.update", id: other.id, set: { primary_key: false } });
      }
    }
  }
  const set: Partial<Column> = {};
  if (column.primary_key !== wantsPrimary) {
    set.primary_key = wantsPrimary;
  }
  if (column.unique !== wantsUnique) {
    set.unique = wantsUnique;
  }
  if (wantsPrimary && column.nullable) {
    set.nullable = false;
  }
  if (Object.keys(set).length > 0) {
    operations.push({ op: "column.update", id: column.id, set });
  }
  const existingIndex = singleColumnIndex(table, column);
  if (keyType === "index" && !existingIndex) {
    operations.push({
      op: "index.add",
      table_id: table.id,
      index: {
        id: newIndexId(),
        name: null,
        kind: "index",
        method: null,
        parts: [{ column_id: column.id, order: "asc" }],
        comment: "",
      },
    });
  } else if (keyType !== "index" && existingIndex) {
    operations.push({ op: "index.delete", id: existingIndex.id });
  }
  return operations;
}
