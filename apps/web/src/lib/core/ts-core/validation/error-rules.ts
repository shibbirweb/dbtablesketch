// Errors: the document is inconsistent (06-data-model.md, Validation).
import type { Check, Column, Diagram, Id, Issue, Table } from "@dbtablesketch/core-protocol";

import { collectObjectIds } from "../document-lookup";
import { hasIdentityColumns, identityColumns } from "../identity-columns";
import { hasSchemas, schemaKeysById, shownTableName } from "../schema-names";
import { CascadeTree, refusesCascadePaths } from "./cascade-tree";
import { checkLabel, checksOf, nameKey, type ValidationRule } from "./validation-rule";

function missingReferences(document: Diagram): Issue[] {
  const ids = collectObjectIds(document);
  const issues: Issue[] = [];
  // The ids start with the table the owner belongs to, when there is one, so the panel can locate
  // the issue and the table shows its badge.
  const report = (objectIds: Id[], missingId: Id, what: string) =>
    issues.push({
      code: "missing_reference",
      message: `${what} points to ${missingId}, which does not exist`,
      object_ids: objectIds,
    });
  for (const namedEnum of document.schema.enums) {
    if (namedEnum.schema_id && ids.get(namedEnum.schema_id) !== "schema") {
      report([namedEnum.id], namedEnum.schema_id, `Enum ${namedEnum.name}'s schema`);
    }
  }
  for (const table of document.schema.tables) {
    if (table.schema_id && ids.get(table.schema_id) !== "schema") {
      report([table.id], table.schema_id, `Table ${shownTableName(document, table)}'s schema`);
    }
    if (table.group_id && ids.get(table.group_id) !== "group") {
      report([table.id], table.group_id, `Table ${shownTableName(document, table)}'s group`);
    }
    const columnIds = new Set(table.columns.map((column) => column.id));
    for (const column of table.columns) {
      if ("enum_id" in column.type && ids.get(column.type.enum_id) !== "enum") {
        report(
          [table.id, column.id],
          column.type.enum_id,
          `Column ${shownTableName(document, table)}.${column.name}'s enum`,
        );
      }
    }
    for (const index of table.indexes) {
      for (const part of index.parts) {
        if ("column_id" in part && !columnIds.has(part.column_id)) {
          report(
            [table.id, index.id],
            part.column_id,
            `An index of table ${shownTableName(document, table)}`,
          );
        }
      }
    }
    for (const columnId of table.records?.columns ?? []) {
      if (!columnIds.has(columnId)) {
        report([table.id], columnId, `Table ${shownTableName(document, table)}'s records`);
      }
    }
  }
  for (const relationship of document.schema.relationships) {
    const endTableIds = [relationship.from.table_id, relationship.to.table_id].filter(
      (tableId) => ids.get(tableId) === "table",
    );
    const relationshipIds = [relationship.id, ...new Set(endTableIds)];
    for (const end of [relationship.from, relationship.to]) {
      const table = document.schema.tables.find((candidate) => candidate.id === end.table_id);
      if (!table) {
        report(relationshipIds, end.table_id, "A relationship");
        continue;
      }
      for (const columnId of end.column_ids) {
        if (!table.columns.some((column) => column.id === columnId)) {
          report(relationshipIds, columnId, "A relationship");
        }
      }
    }
  }
  for (const note of document.schema.notes) {
    if (note.group_id && ids.get(note.group_id) !== "group") {
      report([note.id], note.group_id, "A note's group");
    }
  }
  return issues;
}

/**
 * Two tables of one schema with the same name, ignoring case. A dialect without schemas writes the
 * names alone, so there every table counts (DB-09.4, DB-09.7).
 */
function duplicateTableNames(document: Diagram): Issue[] {
  const schemaKeys = schemaKeysById(document.dialect, document.schema.schemas);
  const schemaKeyOf = (schemaId: Id | null): string =>
    schemaId && hasSchemas(document.dialect) ? (schemaKeys.get(schemaId) ?? schemaId) : "";
  const byName = new Map<string, Table[]>();
  for (const table of document.schema.tables) {
    const key = `${schemaKeyOf(table.schema_id)}\u0000${nameKey(table.name)}`;
    byName.set(key, [...(byName.get(key) ?? []), table]);
  }
  return [...byName.values()]
    .filter((tables) => tables.length > 1)
    .map((tables) => ({
      code: "duplicate_table_name",
      message: `${tables.length} tables are named ${shownTableName(document, tables[0]!)}`,
      object_ids: tables.map((table) => table.id),
    }));
}

function duplicateColumnNames(document: Diagram): Issue[] {
  const issues: Issue[] = [];
  for (const table of document.schema.tables) {
    const byName = new Map<string, Column[]>();
    for (const column of table.columns) {
      const key = nameKey(column.name);
      byName.set(key, [...(byName.get(key) ?? []), column]);
    }
    for (const columns of byName.values()) {
      if (columns.length > 1) {
        issues.push({
          code: "duplicate_column_name",
          message: `Table ${shownTableName(document, table)} has ${columns.length} columns named ${columns[0]!.name}`,
          object_ids: [table.id, ...columns.map((column) => column.id)],
        });
      }
    }
  }
  return issues;
}

function multiplePrimaryKeys(document: Diagram): Issue[] {
  return document.schema.tables.flatMap((table) => {
    const flagged = table.columns.filter((column) => column.primary_key).map((column) => column.id);
    const primaryIndexes = table.indexes
      .filter((index) => index.kind === "primary")
      .map((index) => index.id);
    if (flagged.length + primaryIndexes.length <= 1) {
      return [];
    }
    return [
      {
        code: "multiple_primary_keys",
        message: `Table ${shownTableName(document, table)} defines its primary key more than once`,
        object_ids: [table.id, ...flagged, ...primaryIndexes],
      },
    ];
  });
}

/** Tables with more than one identity column, which SQL Server refuses (CO-07.4). */
function multipleIdentityColumns(document: Diagram): Issue[] {
  if (!hasIdentityColumns(document.dialect)) {
    return [];
  }
  return document.schema.tables.flatMap((table) => {
    const columns = identityColumns(table);
    if (columns.length <= 1) {
      return [];
    }
    return [
      {
        code: "multiple_identity_columns",
        message: `Table ${shownTableName(document, table)} has ${columns.length} identity columns, which SQL Server refuses`,
        object_ids: [table.id, ...columns.map((column) => column.id)],
      },
    ];
  });
}

function relationshipColumnCounts(document: Diagram): Issue[] {
  const tableIds = new Set(document.schema.tables.map((table) => table.id));
  return document.schema.relationships
    .filter(
      (relationship) => relationship.from.column_ids.length !== relationship.to.column_ids.length,
    )
    .map((relationship) => ({
      code: "relationship_column_count",
      message: `Relationship ${relationship.name ?? relationship.id} links ${relationship.from.column_ids.length} columns to ${relationship.to.column_ids.length}`,
      object_ids: tableIds.has(relationship.from.table_id)
        ? [relationship.id, relationship.from.table_id]
        : [relationship.id],
    }));
}

/**
 * Foreign keys the database refuses because their action would reach a table twice. They are taken
 * in document order, as a script creates them, so each problem is listed once, on the key that
 * closes it.
 */
function multipleCascadePaths(document: Diagram): Issue[] {
  if (!refusesCascadePaths(document.dialect)) {
    return [];
  }
  const { tables, relationships } = document.schema;
  const tablePositions = new Map(tables.map((table, position) => [table.id, position]));
  const cascades = new CascadeTree(tables.length);
  const issues: Issue[] = [];
  for (const relationship of relationships) {
    const referencing = tablePositions.get(relationship.from.table_id);
    const referenced = tablePositions.get(relationship.to.table_id);
    if (
      relationship.kind === "many_to_many" ||
      referencing === undefined ||
      referenced === undefined
    ) {
      continue;
    }
    const conflict = cascades.join(referenced, referencing, relationship);
    if (!conflict) {
      continue;
    }
    const start = shownTableName(document, tables[conflict.start]!);
    const reached = shownTableName(document, tables[conflict.reached]!);
    issues.push({
      code: "multiple_cascade_paths",
      message: conflict.isCircle
        ? conflict.start === conflict.reached
          ? `${reached} is reached from itself by a cascading foreign key, which SQL Server refuses`
          : `${reached} and ${start} reach each other by cascading foreign keys, which SQL Server refuses`
        : `${reached} is reached from ${start} by two cascading foreign keys, which SQL Server refuses`,
      object_ids: [relationship.id, relationship.from.table_id],
    });
  }
  return issues;
}

/** Checks without an expression (CO-20.7). */
function emptyChecks(document: Diagram): Issue[] {
  return document.schema.tables.flatMap((table) =>
    checksOf(table)
      .filter(({ check }) => check.expression.trim() === "")
      .map(({ columnIds, check }) => ({
        code: "empty_check",
        message: `${checkLabel(document, table, check)} has no expression`,
        object_ids: [table.id, ...columnIds, check.id],
      })),
  );
}

/** Checks of one table with the same name, ignoring case, its columns' among them (CO-20.7). */
function duplicateCheckNames(document: Diagram): Issue[] {
  return document.schema.tables.flatMap((table) => {
    const byName = new Map<string, Check[]>();
    for (const { check } of checksOf(table)) {
      const key = nameKey(check.name ?? "");
      if (key !== "") {
        byName.set(key, [...(byName.get(key) ?? []), check]);
      }
    }
    return [...byName.values()]
      .filter((checks) => checks.length > 1)
      .map((checks) => ({
        code: "duplicate_check_name",
        message: `Table ${shownTableName(document, table)} has ${checks.length} checks named ${checks[0]!.name!.trim()}`,
        object_ids: [table.id, ...checks.map((check) => check.id)],
      }));
  });
}

export const errorRules: ValidationRule[] = [
  { code: "missing_reference", severity: "error", check: missingReferences },
  { code: "duplicate_table_name", severity: "error", check: duplicateTableNames },
  { code: "duplicate_column_name", severity: "error", check: duplicateColumnNames },
  { code: "multiple_primary_keys", severity: "error", check: multiplePrimaryKeys },
  { code: "multiple_identity_columns", severity: "error", check: multipleIdentityColumns },
  { code: "relationship_column_count", severity: "error", check: relationshipColumnCounts },
  { code: "multiple_cascade_paths", severity: "error", check: multipleCascadePaths },
  { code: "empty_check", severity: "error", check: emptyChecks },
  { code: "duplicate_check_name", severity: "error", check: duplicateCheckNames },
];
