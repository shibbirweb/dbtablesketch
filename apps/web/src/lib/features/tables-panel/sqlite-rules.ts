// SQLite's own rules in the Tables list (DB-10): the affinity it gives a type name, and which
// column can count by itself. The cores have the same affinity rules, which the app cannot
// import; `sqlite-affinity.json` in the shared fixtures keeps the three alike.
import type { Column, Operation, Table } from "@dbtablesketch/core-protocol";

export type SqliteAffinity = "integer" | "text" | "blob" | "real" | "numeric";

/** The rules in SQLite's order (DB-10.3): the first whose text the name contains wins. */
const affinityRules: readonly { affinity: SqliteAffinity; namesContaining: readonly string[] }[] = [
  { affinity: "integer", namesContaining: ["int"] },
  { affinity: "text", namesContaining: ["char", "clob", "text"] },
  { affinity: "blob", namesContaining: ["blob"] },
  { affinity: "real", namesContaining: ["real", "floa", "doub"] },
];

/** The affinity SQLite gives a type name, ignoring case; no name is blob. */
export function sqliteAffinity(typeName: string): SqliteAffinity {
  const wanted = typeName.trim().toLowerCase();
  if (wanted === "") {
    return "blob";
  }
  const matchingRule = affinityRules.find((rule) =>
    rule.namesContaining.some((text) => wanted.includes(text)),
  );
  return matchingRule?.affinity ?? "numeric";
}

/**
 * Whether SQLite lets a column count by itself (DB-10.4): only an `integer` that is the table's
 * whole primary key, since `AUTOINCREMENT` follows nothing but `INTEGER PRIMARY KEY`.
 */
export function canCountInSqlite(table: Table, column: Column): boolean {
  const { type } = column;
  const isPlainInteger =
    "name" in type &&
    type.name.toLowerCase() === "integer" &&
    type.params.length === 0 &&
    type.array_dims === 0;
  return (
    isPlainInteger &&
    column.primary_key &&
    table.columns.every((other) => other.id === column.id || !other.primary_key) &&
    table.indexes.every((index) => index.kind !== "primary")
  );
}

/** The table's columns as the operations' type and key changes leave them. */
function columnsAfter(table: Table, operations: readonly Operation[]): Column[] {
  return table.columns.map((column) =>
    operations.reduce<Column>(
      (changed, operation) =>
        operation.op === "column.update" && operation.id === column.id
          ? { ...changed, ...operation.set }
          : changed,
      column,
    ),
  );
}

/**
 * The operations that switch auto increment off on every column that could count and no longer
 * can once `operations` have run (D19): the setting is not offered there, so nobody could switch
 * it off by hand. They go in the same undo step. A column that could count is cleared whatever it
 * shows now, since an auto increment just switched on may not have reached `table` yet.
 */
export function stopCountingOperations(
  table: Table,
  operations: readonly Operation[],
): Operation[] {
  const columns = columnsAfter(table, operations);
  const tableAfter: Table = { ...table, columns };
  return columns.flatMap((column, position): Operation[] => {
    const columnBefore = table.columns[position]!;
    const mayCount = columnBefore.auto_increment || canCountInSqlite(table, columnBefore);
    return mayCount && !canCountInSqlite(tableAfter, column)
      ? [{ op: "column.update", id: column.id, set: { auto_increment: false } }]
      : [];
  });
}
