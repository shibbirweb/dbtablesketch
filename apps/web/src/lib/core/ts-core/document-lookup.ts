// Finding objects in the document by id. References use ids, never names (06-data-model.md), so
// every operation starts here; a missing id fails with `not_found`, a taken one with `conflict`.
import type { Column, Diagram, Id, Relationship, Table } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "./core-failure";

export type ObjectKindInDocument =
  | "diagram"
  | "schema"
  | "enum"
  | "table"
  | "column"
  | "index"
  | "check"
  | "relationship"
  | "group"
  | "note";

/** Every id in the document with the kind of object it names. */
export function collectObjectIds(document: Diagram): Map<Id, ObjectKindInDocument> {
  const ids = new Map<Id, ObjectKindInDocument>([[document.id, "diagram"]]);
  const schema = document.schema;
  for (const namespace of schema.schemas) {
    ids.set(namespace.id, "schema");
  }
  for (const namedEnum of schema.enums) {
    ids.set(namedEnum.id, "enum");
  }
  for (const table of schema.tables) {
    ids.set(table.id, "table");
    for (const column of table.columns) {
      ids.set(column.id, "column");
      for (const check of column.checks) {
        ids.set(check.id, "check");
      }
    }
    for (const index of table.indexes) {
      ids.set(index.id, "index");
    }
    for (const check of table.checks) {
      ids.set(check.id, "check");
    }
  }
  for (const relationship of schema.relationships) {
    ids.set(relationship.id, "relationship");
  }
  for (const group of schema.groups) {
    ids.set(group.id, "group");
  }
  for (const note of schema.notes) {
    ids.set(note.id, "note");
  }
  return ids;
}

/** Every group, table and note, in the order `index.get` lists them. */
export function everyObjectId(document: Diagram): Id[] {
  const { groups, tables, notes } = document.schema;
  return [...groups, ...tables, ...notes].map((object) => object.id);
}

/** Fails with `conflict` when an object with this id already exists (09: the core rejects duplicates). */
export function requireUnusedIds(document: Diagram, ids: Id[]): void {
  const taken = collectObjectIds(document);
  const seen = new Set<Id>();
  for (const id of ids) {
    if (taken.has(id) || seen.has(id)) {
      throw new CoreFailure("conflict", `An object with id ${id} already exists`, { id });
    }
    seen.add(id);
  }
}

function notFound(kind: string, id: Id): CoreFailure {
  return new CoreFailure("not_found", `${kind} ${id} does not exist`, { id });
}

export function findTable(document: Diagram, tableId: Id): Table | undefined {
  return document.schema.tables.find((table) => table.id === tableId);
}

export function requireTable(document: Diagram, tableId: Id): Table {
  const table = findTable(document, tableId);
  if (!table) {
    throw notFound("Table", tableId);
  }
  return table;
}

export function findColumn(
  document: Diagram,
  columnId: Id,
): { table: Table; column: Column; position: number } | undefined {
  for (const table of document.schema.tables) {
    const position = table.columns.findIndex((column) => column.id === columnId);
    if (position >= 0) {
      return { table, column: table.columns[position]!, position };
    }
  }
  return undefined;
}

export function requireColumn(
  document: Diagram,
  columnId: Id,
): { table: Table; column: Column; position: number } {
  const found = findColumn(document, columnId);
  if (!found) {
    throw notFound("Column", columnId);
  }
  return found;
}

export function requireRelationship(
  document: Diagram,
  relationshipId: Id,
): { relationship: Relationship; position: number } {
  const position = document.schema.relationships.findIndex(
    (relationship) => relationship.id === relationshipId,
  );
  if (position < 0) {
    throw notFound("Relationship", relationshipId);
  }
  return { relationship: document.schema.relationships[position]!, position };
}

export function requireSchemaReference(document: Diagram, schemaId: Id | null | undefined): void {
  if (schemaId && !document.schema.schemas.some((namespace) => namespace.id === schemaId)) {
    throw notFound("Schema", schemaId);
  }
}

export function requireGroupReference(document: Diagram, groupId: Id | null | undefined): void {
  if (groupId && !document.schema.groups.some((group) => group.id === groupId)) {
    throw notFound("Group", groupId);
  }
}

export function requireEnumReference(document: Diagram, column: Column): void {
  if ("enum_id" in column.type) {
    const enumId = column.type.enum_id;
    if (!document.schema.enums.some((namedEnum) => namedEnum.id === enumId)) {
      throw notFound("Enum", enumId);
    }
  }
}

export function relationshipsOfTable(document: Diagram, tableId: Id): Relationship[] {
  return document.schema.relationships.filter(
    (relationship) =>
      relationship.from.table_id === tableId || relationship.to.table_id === tableId,
  );
}
