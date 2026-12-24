// One validation rule (06-data-model.md, Validation): it reads the document and reports issues
// with the ids of the objects involved. Rules never block editing. A new rule is a new entry in
// the registry (./index.ts), never a branch in a growing match.
import type { Check, Diagram, Id, Issue, Table } from "@dbtablesketch/core-protocol";

import { shownTableName } from "../schema-names";

export type ValidationRule = {
  code: string;
  severity: "error" | "warning";
  check: (document: Diagram) => Issue[];
};

/** Case-insensitive name key: databases treat most identifiers that way. */
export function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

/** What messages call a check: by its name when it has one. */
export function checkLabel(document: Diagram, table: Table, check: Check): string {
  const name = check.name?.trim();
  const tableName = shownTableName(document, table);
  return name ? `Check ${name} of table ${tableName}` : `A check of table ${tableName}`;
}

/** The checks of a table's columns, each with its column's id, then the table's own. */
export function checksOf(table: Table): { columnIds: Id[]; check: Check }[] {
  return [
    ...table.columns.flatMap((column) =>
      column.checks.map((check) => ({ columnIds: [column.id], check })),
    ),
    ...table.checks.map((check) => ({ columnIds: [], check })),
  ];
}
