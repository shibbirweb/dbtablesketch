// The columns a foreign key joins, for a referenced table in the input (sql-schema-builder.ts) and
// for one on the canvas (links-to-diagram.ts, IM-13), so both follow the same rules and say the
// same in the import log.
import type { Column, Id, Relationship, Table } from "@dbtablesketch/core-protocol";

import { nameKey } from "../validation/validation-rule";
import type { ImportedForeignKey } from "./importer";

export function findColumn(table: Table, columnName: string): Column | undefined {
  return (
    table.columns.find((column) => column.name === columnName) ??
    table.columns.find((column) => nameKey(column.name) === nameKey(columnName))
  );
}

function primaryKeyColumns(table: Table): Column[] {
  const flagged = table.columns.filter((column) => column.primary_key);
  if (flagged.length > 0) {
    return flagged;
  }
  const primary = table.indexes.find((index) => index.kind === "primary");
  return (primary?.parts ?? []).flatMap((part) => {
    const column =
      "column_id" in part
        ? table.columns.find((candidate) => candidate.id === part.column_id)
        : undefined;
    return column ? [column] : [];
  });
}

/** Whether these columns are the table's primary key or a unique key (a one-to-one link). */
function isUniqueKey(table: Table, columnIds: Id[]): boolean {
  const wanted = [...columnIds].sort().join(",");
  if (columnIds.length === 1) {
    const column = table.columns.find((candidate) => candidate.id === columnIds[0]);
    if (
      column &&
      (column.unique || (column.primary_key && primaryKeyColumns(table).length === 1))
    ) {
      return true;
    }
  }
  return table.indexes.some(
    (index) =>
      index.kind !== "index" &&
      index.parts
        .flatMap((part) => ("column_id" in part ? [part.column_id] : []))
        .sort()
        .join(",") === wanted,
  );
}

/** The log line of a statement that refers to a table nobody has. */
export function missingTableMessage(
  what: string,
  schemaName: string | null,
  tableName: string,
): string {
  const writtenName = schemaName ? `${schemaName}.${tableName}` : tableName;
  return `${what} refers to table ${writtenName}, which is not defined; it was not imported`;
}

/** The relationship a foreign key makes between two tables, or why it makes none. */
export function relationshipBetween(
  from: Table,
  target: Table,
  foreignKey: ImportedForeignKey,
): { relationship: Omit<Relationship, "id"> } | { problem: string } {
  const toColumns = foreignKey.to_columns
    ? foreignKey.to_columns.map((columnName) => findColumn(target, columnName))
    : primaryKeyColumns(target);
  const missing = [
    ...foreignKey.missing_from_columns,
    ...(foreignKey.to_columns ?? []).filter((_, index) => !toColumns[index]),
  ];
  const between = `Foreign key from ${from.name} to ${target.name}`;
  if (missing.length > 0 || toColumns.length === 0) {
    return {
      problem: `${between} names columns that do not exist (${missing.join(", ") || "no primary key"}); it was not imported`,
    };
  }
  const fromColumnIds = foreignKey.from_column_ids;
  if (fromColumnIds.length !== toColumns.length) {
    return {
      problem: `${between} has ${fromColumnIds.length} columns on one side and ${toColumns.length} on the other; it was not imported`,
    };
  }
  return {
    relationship: {
      name: foreignKey.name,
      kind: isUniqueKey(from, fromColumnIds) ? "one_to_one" : "many_to_one",
      from: { table_id: from.id, column_ids: fromColumnIds },
      to: { table_id: target.id, column_ids: toColumns.map((column) => column!.id) },
      from_optional: from.columns.some(
        (column) => column.nullable && fromColumnIds.includes(column.id),
      ),
      to_optional: false,
      on_delete: foreignKey.on_delete,
      on_update: foreignKey.on_update,
      color: null,
      comment: "",
    },
  };
}
