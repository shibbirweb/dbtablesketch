// The primary key of a table as the exports write it.
import type { Id, Table } from "@dbtablesketch/core-protocol";

/** The ids of the key's columns: the flagged columns, or the parts of the composite primary index. */
export function primaryKeyColumnIds(table: Table): Id[] {
  const flagged = table.columns.filter((column) => column.primary_key).map((column) => column.id);
  if (flagged.length > 0) {
    return flagged;
  }
  const primary = table.indexes.find((index) => index.kind === "primary");
  return (primary?.parts ?? []).flatMap((part) => ("column_id" in part ? [part.column_id] : []));
}
