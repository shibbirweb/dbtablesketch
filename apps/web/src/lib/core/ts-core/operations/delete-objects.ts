// Deleting objects, shared by every `*.delete` operation and `objects.delete`. Each delete also
// removes what depends on the object (09-core-interface.md, Operations): a table's relationships
// and layout, a column's index parts, relationships and sample data, a group's layout and, when
// asked, its members.
import type { Group, Id, Table } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { requireColumn } from "../document-lookup";
import { enumTypeName, renameEnumInDefaults } from "./enum-casts";
import type { OperationContext } from "./operation-context";

/** Removes the relationship at `position` and its layout entry. */
export function removeRelationship(context: OperationContext, position: number): void {
  const { document, recorder, change } = context;
  const relationship = recorder.removeAt(document.schema.relationships, position);
  recorder.deleteEntry(document.layout.relationships, relationship.id);
  change.touch(relationship.id, relationship.from.table_id, relationship.to.table_id);
  change.markSchemaChanged();
}

export function deleteRelationship(context: OperationContext, relationshipId: Id): void {
  const position = context.document.schema.relationships.findIndex(
    (relationship) => relationship.id === relationshipId,
  );
  if (position < 0) {
    throw new CoreFailure("not_found", `Relationship ${relationshipId} does not exist`, {
      id: relationshipId,
    });
  }
  removeRelationship(context, position);
}

/** Every id a table holds: itself, its columns, indexes and checks. */
export function idsInTable(table: Table): Id[] {
  return [
    table.id,
    ...table.columns.flatMap((column) => [column.id, ...column.checks.map((check) => check.id)]),
    ...table.indexes.map((index) => index.id),
    ...table.checks.map((check) => check.id),
  ];
}

export function deleteTable(context: OperationContext, table: Table): void {
  const { document, recorder, change } = context;
  const relationships = document.schema.relationships;
  for (let position = relationships.length - 1; position >= 0; position--) {
    const relationship = relationships[position]!;
    if (relationship.from.table_id === table.id || relationship.to.table_id === table.id) {
      removeRelationship(context, position);
    }
  }
  recorder.deleteEntry(document.layout.tables, table.id);
  recorder.removeAt(document.schema.tables, document.schema.tables.indexOf(table));
  change.touch(...idsInTable(table));
  if (table.group_id) {
    change.touch(table.group_id);
  }
  change.markSchemaChanged();
}

export function deleteColumn(context: OperationContext, columnId: Id): void {
  const { document, recorder, change } = context;
  const { table, column, position } = requireColumn(document, columnId);
  const relationships = document.schema.relationships;
  for (let candidate = relationships.length - 1; candidate >= 0; candidate--) {
    const relationship = relationships[candidate]!;
    if (
      relationship.from.column_ids.includes(column.id) ||
      relationship.to.column_ids.includes(column.id)
    ) {
      removeRelationship(context, candidate);
    }
  }
  for (let candidate = table.indexes.length - 1; candidate >= 0; candidate--) {
    const index = table.indexes[candidate]!;
    const parts = index.parts.filter(
      (part) => !("column_id" in part) || part.column_id !== column.id,
    );
    if (parts.length === 0) {
      recorder.removeAt(table.indexes, candidate);
      change.touch(index.id);
    } else if (parts.length !== index.parts.length) {
      recorder.setField(index, "parts", parts);
      change.touch(index.id);
    }
  }
  const records = table.records;
  const recordsPosition = records?.columns.indexOf(column.id) ?? -1;
  if (records && recordsPosition >= 0) {
    const keep = (_value: unknown, valuePosition: number) => valuePosition !== recordsPosition;
    recorder.setField(table, "records", {
      columns: records.columns.filter(keep),
      rows: records.rows.map((row) => row.filter(keep)),
    });
  }
  recorder.removeAt(table.columns, position);
  change.touch(column.id, ...column.checks.map((check) => check.id), table.id);
  change.markSchemaChanged();
}

export function deleteIndex(context: OperationContext, indexId: Id): void {
  for (const table of context.document.schema.tables) {
    const position = table.indexes.findIndex((index) => index.id === indexId);
    if (position >= 0) {
      context.recorder.removeAt(table.indexes, position);
      context.change.touch(indexId, table.id);
      context.change.markSchemaChanged();
      return;
    }
  }
  throw new CoreFailure("not_found", `Index ${indexId} does not exist`, { id: indexId });
}

export function deleteCheck(context: OperationContext, checkId: Id): void {
  for (const table of context.document.schema.tables) {
    const owners = [table, ...table.columns];
    for (const owner of owners) {
      const position = owner.checks.findIndex((check) => check.id === checkId);
      if (position >= 0) {
        context.recorder.removeAt(owner.checks, position);
        context.change.touch(checkId, owner.id, table.id);
        context.change.markSchemaChanged();
        return;
      }
    }
  }
  throw new CoreFailure("not_found", `Check ${checkId} does not exist`, { id: checkId });
}

export function deleteNote(context: OperationContext, noteId: Id): void {
  const { document, recorder, change } = context;
  const position = document.schema.notes.findIndex((note) => note.id === noteId);
  if (position < 0) {
    throw new CoreFailure("not_found", `Note ${noteId} does not exist`, { id: noteId });
  }
  const note = recorder.removeAt(document.schema.notes, position);
  recorder.deleteEntry(document.layout.notes, noteId);
  change.touch(noteId);
  if (note.group_id) {
    change.touch(note.group_id);
  }
}

/** Deletes a group; its members leave the group, or are deleted with it. */
export function deleteGroup(
  context: OperationContext,
  group: Group,
  members: "keep_members" | "delete_members",
): void {
  const { document, recorder, change } = context;
  for (const table of [...document.schema.tables]) {
    if (table.group_id === group.id) {
      if (members === "delete_members") {
        deleteTable(context, table);
      } else {
        recorder.setField(table, "group_id", null);
        change.touch(table.id);
      }
    }
  }
  for (const note of [...document.schema.notes]) {
    if (note.group_id === group.id) {
      if (members === "delete_members") {
        deleteNote(context, note.id);
      } else {
        recorder.setField(note, "group_id", null);
        change.touch(note.id);
      }
    }
  }
  recorder.deleteEntry(document.layout.groups, group.id);
  recorder.removeAt(document.schema.groups, document.schema.groups.indexOf(group));
  change.touch(group.id);
  change.markSchemaChanged();
}

/**
 * Deletes a schema; its tables and enums move to the dialect's default schema, and defaults that
 * cast to those enums lose the schema's name.
 */
export function deleteSchema(context: OperationContext, schemaId: Id): void {
  const { document, recorder, change } = context;
  const position = document.schema.schemas.findIndex((namespace) => namespace.id === schemaId);
  if (position < 0) {
    throw new CoreFailure("not_found", `Schema ${schemaId} does not exist`, { id: schemaId });
  }
  for (const namedEnum of document.schema.enums) {
    if (namedEnum.schema_id === schemaId) {
      const before = enumTypeName(namedEnum, document.schema.schemas);
      renameEnumInDefaults(context, namedEnum.id, before, { ...before, schemaName: null });
    }
  }
  for (const object of [...document.schema.tables, ...document.schema.enums]) {
    if (object.schema_id === schemaId) {
      recorder.setField(object, "schema_id", null);
      change.touch(object.id);
    }
  }
  recorder.removeAt(document.schema.schemas, position);
  change.touch(schemaId);
  change.markSchemaChanged();
}

/** Deletes an enum; refused with `conflict` while columns still use it. */
export function deleteEnum(context: OperationContext, enumId: Id): void {
  const { document, recorder, change } = context;
  const position = document.schema.enums.findIndex((namedEnum) => namedEnum.id === enumId);
  if (position < 0) {
    throw new CoreFailure("not_found", `Enum ${enumId} does not exist`, { id: enumId });
  }
  const users = document.schema.tables.flatMap((table) =>
    table.columns.filter((column) => "enum_id" in column.type && column.type.enum_id === enumId),
  );
  if (users.length > 0) {
    throw new CoreFailure("conflict", `Enum ${enumId} is still used by ${users.length} columns`, {
      id: enumId,
      column_ids: users.map((column) => column.id),
    });
  }
  recorder.removeAt(document.schema.enums, position);
  change.touch(enumId);
  change.markSchemaChanged();
}
