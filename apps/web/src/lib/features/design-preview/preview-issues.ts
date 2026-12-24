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
    label: `${diagram.shownNameOf(targetTable)}.${targetColumn.name}`,
  };
}

function isIndexed(table: SampleTable, column: SampleColumn): boolean {
  return (
    column.keyType !== "none" ||
    table.indexes.some((tableIndex) => tableIndex.columnIds[0] === column.id)
  );
}

/** Names compared with a value that are none of the table's columns, strings left out. */
function unknownCheckNames(table: SampleTable, expression: string): string[] {
  const comparedNames = expression
    .replace(/'[^']*'/g, "''")
    .matchAll(/(?<![\w."])([a-z_]\w*)(?=\s*(?:[<>=]|!=))/gi);
  const names = [...comparedNames].map((match) => match[1]!);
  return [...new Set(names)].filter(
    (name) => !table.columns.some((column) => column.name.toLowerCase() === name.toLowerCase()),
  );
}

/**
 * Two tables of one schema with the same name, and on MySQL, which has no schemas, each table in
 * one (DB-09.4, DB-09.7), worded as the core's.
 */
function schemaIssues(diagram: PreviewDiagram): PreviewIssue[] {
  const issues: PreviewIssue[] = [];
  const tablesByName = new Map<string, SampleTable[]>();
  for (const table of diagram.tables) {
    const key = diagram.shownNameOf(table).toLowerCase();
    tablesByName.set(key, [...(tablesByName.get(key) ?? []), table]);
  }
  for (const [firstTable, ...otherTables] of tablesByName.values()) {
    if (firstTable && otherTables.length > 0) {
      const shownName = diagram.shownNameOf(firstTable);
      issues.push({
        id: `${firstTable.id}:duplicate-table-name`,
        severity: "error",
        tableId: firstTable.id,
        tableName: shownName,
        message: `${otherTables.length + 1} tables are named ${shownName}`,
      });
    }
  }
  if (diagram.defaultSchemaName === null) {
    for (const table of diagram.tables) {
      const schema = diagram.schemas.find((candidate) => candidate.id === table.schemaId);
      if (schema) {
        issues.push({
          id: `${table.id}:schema-not-exported`,
          severity: "warning",
          tableId: table.id,
          tableName: table.name,
          message: `${table.name} is in the schema ${schema.name}, which ${dialectNames[diagram.dialect]} does not have; it is exported without it`,
        });
      }
    }
  }
  return issues;
}

/** The issues of a table's checks and its columns' (CO-20.6, CO-20.7), worded as the core's. */
function checkIssues(diagram: PreviewDiagram, table: SampleTable): PreviewIssue[] {
  const shownName = diagram.shownNameOf(table);
  const checks = [
    ...table.columns.flatMap((column) => column.checks ?? []),
    ...(table.checks ?? []),
  ];
  const base = { tableId: table.id, tableName: shownName };
  const issues: PreviewIssue[] = [];
  const namesSeen = new Map<string, { name: string; count: number }>();
  for (const check of checks) {
    const name = check.name?.trim();
    const label = name ? `Check ${name} of table ${shownName}` : `A check of table ${shownName}`;
    if (name) {
      const seen = namesSeen.get(name.toLowerCase()) ?? { name, count: 0 };
      namesSeen.set(name.toLowerCase(), { ...seen, count: seen.count + 1 });
    }
    if (check.expression.trim() === "") {
      issues.push({
        ...base,
        id: `${check.id}:empty-check`,
        severity: "error",
        message: `${label} has no expression`,
      });
    }
    for (const unknownName of unknownCheckNames(table, check.expression)) {
      issues.push({
        ...base,
        id: `${check.id}:unknown-column:${unknownName}`,
        severity: "warning",
        message: `${label} names ${unknownName}, which is no column of the table`,
      });
    }
  }
  for (const [key, { name, count }] of namesSeen) {
    if (count > 1) {
      issues.push({
        ...base,
        id: `${table.id}:duplicate-check-name:${key}`,
        severity: "error",
        message: `Table ${shownName} has ${count} checks named ${name}`,
      });
    }
  }
  return issues;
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
    const shownName = diagram.shownNameOf(table);
    if (!table.columns.some((column) => column.keyType === "primary")) {
      issues.push({
        id: `${table.id}:no-primary-key`,
        severity: "warning",
        tableId: table.id,
        tableName: shownName,
        message: `${shownName} has no primary key`,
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
            tableName: shownName,
            message: `${shownName}.${column.name} is an enum with no values yet`,
          });
        }
      } else if (!knownColumnType(column.type, dialectTypes(diagram.dialect))) {
        issues.push({
          id: `${column.id}:custom-type`,
          severity: "warning",
          tableId: table.id,
          tableName: shownName,
          message: `${shownName}.${column.name} uses ${column.type}, which is not a ${dialectNames[diagram.dialect]} type; it is kept as a custom type`,
        });
      }
      const linkTarget = suggestedLinkTarget(diagram, table, column);
      if (linkTarget) {
        issues.push({
          id: `${column.id}:unlinked`,
          severity: "warning",
          tableId: table.id,
          tableName: shownName,
          message: `${shownName}.${column.name} looks like a foreign key but has no relationship`,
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
          tableName: shownName,
          message: `${shownName}.${column.name} is a foreign key without an index`,
          fix: {
            label: "Add an index",
            apply: () => diagram.updateColumn(table.id, column.id, { keyType: "index" }),
          },
        });
      }
    }
    issues.push(...checkIssues(diagram, table));
  }
  issues.push(...schemaIssues(diagram));
  for (const relationship of diagram.relationships) {
    const table = diagram.table(relationship.fromTableId);
    const column = diagram.column(relationship.fromTableId, relationship.fromColumnId);
    const isUnique = column?.keyType === "primary" || column?.keyType === "unique";
    if (relationship.kind === "one_to_one" && table && column && !isUnique) {
      const shownName = diagram.shownNameOf(table);
      issues.push({
        id: `${relationship.id}:one-to-one-not-unique`,
        severity: "warning",
        tableId: table.id,
        tableName: shownName,
        message: `${shownName}.${column.name} is one-to-one but not unique`,
        fix: {
          label: "Make it unique",
          apply: () => diagram.updateColumn(table.id, column.id, { keyType: "unique" }),
        },
      });
    }
  }
  return issues;
}
