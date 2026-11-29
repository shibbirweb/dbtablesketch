// Errors: the document is inconsistent (06-data-model.md, Validation).
import type { Diagram, Id, Issue } from "@dbtablesketch/core-protocol";

import { collectObjectIds } from "../document-lookup";
import { nameKey, type ValidationRule } from "./validation-rule";

function missingReferences(document: Diagram): Issue[] {
  const ids = collectObjectIds(document);
  const issues: Issue[] = [];
  const report = (ownerId: Id, missingId: Id, what: string) =>
    issues.push({
      code: "missing_reference",
      message: `${what} points to ${missingId}, which does not exist`,
      object_ids: [ownerId],
    });
  for (const table of document.schema.tables) {
    if (table.schema_id && ids.get(table.schema_id) !== "schema") {
      report(table.id, table.schema_id, `Table ${table.name}'s schema`);
    }
    if (table.group_id && ids.get(table.group_id) !== "group") {
      report(table.id, table.group_id, `Table ${table.name}'s group`);
    }
    const columnIds = new Set(table.columns.map((column) => column.id));
    for (const column of table.columns) {
      if ("enum_id" in column.type && ids.get(column.type.enum_id) !== "enum") {
        report(column.id, column.type.enum_id, `Column ${table.name}.${column.name}'s enum`);
      }
    }
    for (const index of table.indexes) {
      for (const part of index.parts) {
        if ("column_id" in part && !columnIds.has(part.column_id)) {
          report(index.id, part.column_id, `An index of table ${table.name}`);
        }
      }
    }
  }
  for (const relationship of document.schema.relationships) {
    for (const end of [relationship.from, relationship.to]) {
      const table = document.schema.tables.find((candidate) => candidate.id === end.table_id);
      if (!table) {
        report(relationship.id, end.table_id, "A relationship");
        continue;
      }
      for (const columnId of end.column_ids) {
        if (!table.columns.some((column) => column.id === columnId)) {
          report(relationship.id, columnId, "A relationship");
        }
      }
    }
  }
  for (const note of document.schema.notes) {
    if (note.group_id && ids.get(note.group_id) !== "group") {
      report(note.id, note.group_id, "A note's group");
    }
  }
  return issues;
}

function duplicateTableNames(document: Diagram): Issue[] {
  const byName = new Map<string, Id[]>();
  for (const table of document.schema.tables) {
    const key = `${table.schema_id ?? ""}\u0000${nameKey(table.name)}`;
    byName.set(key, [...(byName.get(key) ?? []), table.id]);
  }
  return [...byName.entries()]
    .filter(([, tableIds]) => tableIds.length > 1)
    .map(([key, tableIds]) => ({
      code: "duplicate_table_name",
      message: `${tableIds.length} tables are named ${key.split("\u0000")[1]}`,
      object_ids: tableIds,
    }));
}

function duplicateColumnNames(document: Diagram): Issue[] {
  const issues: Issue[] = [];
  for (const table of document.schema.tables) {
    const byName = new Map<string, Id[]>();
    for (const column of table.columns) {
      const key = nameKey(column.name);
      byName.set(key, [...(byName.get(key) ?? []), column.id]);
    }
    for (const [name, columnIds] of byName) {
      if (columnIds.length > 1) {
        issues.push({
          code: "duplicate_column_name",
          message: `Table ${table.name} has ${columnIds.length} columns named ${name}`,
          object_ids: [table.id, ...columnIds],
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
        message: `Table ${table.name} defines its primary key more than once`,
        object_ids: [table.id, ...flagged, ...primaryIndexes],
      },
    ];
  });
}

function relationshipColumnCounts(document: Diagram): Issue[] {
  return document.schema.relationships
    .filter(
      (relationship) => relationship.from.column_ids.length !== relationship.to.column_ids.length,
    )
    .map((relationship) => ({
      code: "relationship_column_count",
      message: `Relationship ${relationship.name ?? relationship.id} links ${relationship.from.column_ids.length} columns to ${relationship.to.column_ids.length}`,
      object_ids: [relationship.id],
    }));
}

export const errorRules: ValidationRule[] = [
  { code: "missing_reference", severity: "error", check: missingReferences },
  { code: "duplicate_table_name", severity: "error", check: duplicateTableNames },
  { code: "duplicate_column_name", severity: "error", check: duplicateColumnNames },
  { code: "multiple_primary_keys", severity: "error", check: multiplePrimaryKeys },
  { code: "relationship_column_count", severity: "error", check: relationshipColumnCounts },
];
