// Live checks for the design preview's Issues panel (EX-12), each with a one-click fix where
// there is an obvious one. In Phase 1 the core's validation rules produce issues; this is the
// shape the panel is designed for.
import type { ColumnEnd, PreviewDiagram } from "./preview-diagram.svelte.ts";
import { knownColumnType } from "./postgresql-types.ts";
import { dialectNames, dialectTypes } from "./preview-dialects.ts";
import type { SampleColumn, SampleTable } from "./sample-schema.ts";

import { dialectChangeIssues } from "#lib/features/issues/dialect-change-issues.ts";
import type { IssueFix } from "#lib/features/issues/panel-issue.ts";

export type PreviewIssue = {
  id: string;
  severity: "warning" | "error";
  tableId: string;
  tableName: string;
  message: string;
  fix?: IssueFix;
};

/**
 * The key column a `<name>_id` column most likely points at: the primary key of the table named
 * `<name>`, `<name>s` or `<name>es`, or the same table for `parent_id`. Used for the "Link to"
 * suggestions.
 */
export function suggestedLinkTarget(
  diagram: PreviewDiagram,
  table: SampleTable,
  column: SampleColumn,
): (ColumnEnd & { label: string }) | undefined {
  const match = /^(.+)_id$/.exec(column.name);
  if (!match || column.keyType === "primary" || diagram.foreignKeyColumnIds.has(column.id)) {
    return undefined;
  }
  const baseName = match[1] ?? "";
  const candidateNames = [baseName, `${baseName}s`, `${baseName}es`, baseName.replace(/y$/, "ies")];
  // `parent_id` is the usual self-reference (a tree of categories, comments, ...).
  const targetTable =
    baseName === "parent"
      ? table
      : diagram.tables.find(
          (candidate) => candidate.id !== table.id && candidateNames.includes(candidate.name),
        );
  const targetColumn = targetTable?.columns.find((candidate) => candidate.keyType === "primary");
  if (!targetTable || !targetColumn) {
    return undefined;
  }
  return {
    tableId: targetTable.id,
    columnId: targetColumn.id,
    label: `${targetTable.name}.${targetColumn.name}`,
  };
}

function isIndexed(table: SampleTable, column: SampleColumn): boolean {
  return (
    column.keyType !== "none" ||
    table.indexes.some((tableIndex) => tableIndex.columnIds[0] === column.id)
  );
}

export function diagramIssues(diagram: PreviewDiagram): PreviewIssue[] {
  // The last dialect switch's columns without an exact match come first (DB-14.2).
  const issues: PreviewIssue[] = dialectChangeIssues(
    diagram.dialectSwitchReport,
    diagram.dialect,
    dialectNames[diagram.dialect],
    (tableId) => diagram.table(tableId) !== undefined,
  );
  for (const table of diagram.tables) {
    if (!table.columns.some((column) => column.keyType === "primary")) {
      issues.push({
        id: `${table.id}:no-primary-key`,
        severity: "warning",
        tableId: table.id,
        tableName: table.name,
        message: `${table.name} has no primary key`,
        fix: { label: "Add an id primary key", apply: () => diagram.addPrimaryKey(table.id) },
      });
    }
    for (const column of table.columns) {
      const enumValues = diagram.enumValuesOf(column);
      if (enumValues !== undefined) {
        if (enumValues.length === 0) {
          issues.push({
            id: `${column.id}:enum-without-values`,
            severity: "warning",
            tableId: table.id,
            tableName: table.name,
            message: `${table.name}.${column.name} is an enum with no values yet`,
          });
        }
      } else if (!knownColumnType(column.type, dialectTypes(diagram.dialect))) {
        issues.push({
          id: `${column.id}:custom-type`,
          severity: "warning",
          tableId: table.id,
          tableName: table.name,
          message: `${table.name}.${column.name} uses ${column.type}, which is not a ${dialectNames[diagram.dialect]} type; it is kept as a custom type`,
        });
      }
      const linkTarget = suggestedLinkTarget(diagram, table, column);
      if (linkTarget) {
        issues.push({
          id: `${column.id}:unlinked`,
          severity: "warning",
          tableId: table.id,
          tableName: table.name,
          message: `${table.name}.${column.name} looks like a foreign key but has no relationship`,
          fix: {
            label: `Link to ${linkTarget.label}`,
            apply: () =>
              diagram.linkColumns({ tableId: table.id, columnId: column.id }, linkTarget),
          },
        });
      }
      if (diagram.foreignKeyColumnIds.has(column.id) && !isIndexed(table, column)) {
        issues.push({
          id: `${column.id}:no-index`,
          severity: "warning",
          tableId: table.id,
          tableName: table.name,
          message: `${table.name}.${column.name} is a foreign key without an index`,
          fix: {
            label: "Add an index",
            apply: () => diagram.updateColumn(table.id, column.id, { keyType: "index" }),
          },
        });
      }
    }
  }
  for (const relationship of diagram.relationships) {
    const table = diagram.table(relationship.fromTableId);
    const column = diagram.column(relationship.fromTableId, relationship.fromColumnId);
    const isUnique = column?.keyType === "primary" || column?.keyType === "unique";
    if (relationship.kind === "one_to_one" && table && column && !isUnique) {
      issues.push({
        id: `${relationship.id}:one-to-one-not-unique`,
        severity: "warning",
        tableId: table.id,
        tableName: table.name,
        message: `${table.name}.${column.name} is one-to-one but not unique`,
        fix: {
          label: "Make it unique",
          apply: () => diagram.updateColumn(table.id, column.id, { keyType: "unique" }),
        },
      });
    }
  }
  return issues;
}
