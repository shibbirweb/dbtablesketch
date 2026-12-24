// The document compare mode draws (VH-05.2): the newer side with what was removed put back at its
// old place. It is only drawn, never saved. A pure function of the two documents and the core's
// `diff` answer (09-core-interface.md, Tools), so the core stays a reader of whole files.
import type {
  Column,
  ColumnType,
  Diagram,
  Relationship,
  RequestResult,
  Table,
} from "@dbtablesketch/core-protocol";

import { currentFormatVersion } from "./format";
import { knownDiagramParts } from "./known-parts";

type DiffResult = RequestResult<"diff">;
type DiffObject = DiffResult["removed"][number];

export type BothSides = {
  document: Diagram;
  /**
   * The id an object of the answer has in the document: its own, or another when it was removed
   * and something else has taken its id since.
   */
  drawnIdOf: (object: DiffObject) => string;
};

/** Objects are told apart by kind, and what is in a table by its table too. */
function objectKey(kind: DiffObject["kind"], id: string, tableId = ""): string {
  return JSON.stringify([kind, tableId, id]);
}

/** Every id the document uses, of any kind: the canvas looks objects up by id alone. */
function idsIn({ schema }: Diagram): Set<string> {
  const tableParts = schema.tables.flatMap((table) => [
    table,
    ...table.columns.flatMap((column) => [column, ...column.checks]),
    ...table.indexes,
    ...table.checks,
  ]);
  return new Set(
    [
      ...schema.schemas,
      ...schema.enums,
      ...tableParts,
      ...schema.relationships,
      ...schema.groups,
      ...schema.notes,
    ].map((object) => object.id),
  );
}

/** Puts a removed column after the one it followed, or first when none of those is left. */
function insertAfterPrevious(
  columns: Column[],
  column: Column,
  columnIdsBefore: readonly string[],
): void {
  for (const columnId of columnIdsBefore.toReversed()) {
    const position = columns.findIndex((other) => other.id === columnId);
    if (position !== -1) {
      columns.splice(position + 1, 0, column);
      return;
    }
  }
  columns.unshift(column);
}

/** `base` is the older side and `other` the newer one, as the core's `diff` compared them. */
export function documentOfBothSides(
  base: Diagram,
  other: Diagram,
  removed: DiffResult["removed"],
): BothSides {
  const older = knownDiagramParts(base);
  const document = structuredClone(knownDiagramParts(other));
  document.format_version = currentFormatVersion;
  // The code mode text is of the newer side alone, not of what is drawn.
  document.dbml_text = null;
  const { schema, layout } = document;

  const takenIds = idsIn(document);
  const drawnIds = new Map<string, string>();
  const removedKeys = new Set(
    removed.map((object) => objectKey(object.kind, object.id, object.table_id)),
  );
  const isRemoved = (kind: DiffObject["kind"], id: string, tableId?: string) =>
    removedKeys.has(objectKey(kind, id, tableId));
  const drawnId = (kind: DiffObject["kind"], id: string, tableId?: string) =>
    drawnIds.get(objectKey(kind, id, tableId)) ?? id;

  /** Gives an object that is put back its own id, or a free one when that id is taken again. */
  function putBackId(kind: DiffObject["kind"], id: string, tableId?: string): string {
    let freeId = id;
    for (let attempt = 1; takenIds.has(freeId); attempt += 1) {
      freeId = `${id}-removed-${attempt}`;
    }
    takenIds.add(freeId);
    drawnIds.set(objectKey(kind, id, tableId), freeId);
    return freeId;
  }

  /** Puts back the named schema a removed table or enum was in, when that is gone too. */
  function keepSchema(schemaId: string | null): string | null {
    const isKnown = schema.schemas.some((namedSchema) => namedSchema.id === schemaId);
    const olderSchema = older.schema.schemas.find((namedSchema) => namedSchema.id === schemaId);
    if (!isKnown && olderSchema) {
      schema.schemas.push({ ...olderSchema });
    }
    return isKnown || olderSchema ? schemaId : null;
  }

  for (const olderEnum of older.schema.enums) {
    if (isRemoved("enum", olderEnum.id)) {
      schema.enums.push({
        ...olderEnum,
        id: putBackId("enum", olderEnum.id),
        schema_id: keepSchema(olderEnum.schema_id),
      });
    }
  }
  for (const group of older.schema.groups) {
    if (isRemoved("group", group.id)) {
      const id = putBackId("group", group.id);
      schema.groups.push({ ...group, id });
      const groupLayout = older.layout.groups[group.id];
      if (groupLayout) {
        layout.groups[id] = { ...groupLayout };
      }
    }
  }
  const groupIds = new Set(schema.groups.map((group) => group.id));
  const drawnGroupId = (groupId: string | null): string | null => {
    const id = groupId === null ? null : drawnId("group", groupId);
    return id !== null && groupIds.has(id) ? id : null;
  };

  const drawnType = (type: ColumnType): ColumnType =>
    "enum_id" in type ? { ...type, enum_id: drawnId("enum", type.enum_id) } : type;

  function putBackColumn(column: Column, tableId: string): Column {
    return {
      ...column,
      id: putBackId("column", column.id, tableId),
      type: drawnType(column.type),
      checks: column.checks.map((check) => ({
        ...check,
        id: putBackId("check", check.id, tableId),
      })),
    };
  }

  function putBackTable(table: Table): Table {
    const id = putBackId("table", table.id);
    const columns = table.columns.map((column) => putBackColumn(column, table.id));
    return {
      ...table,
      id,
      schema_id: keepSchema(table.schema_id),
      group_id: drawnGroupId(table.group_id),
      columns,
      indexes: table.indexes.map((index) => ({
        ...index,
        id: putBackId("index", index.id, table.id),
        parts: index.parts.map((part) =>
          "column_id" in part
            ? { ...part, column_id: drawnId("column", part.column_id, table.id) }
            : part,
        ),
      })),
      checks: table.checks.map((check) => ({
        ...check,
        id: putBackId("check", check.id, table.id),
      })),
      // Sample data is not drawn.
      records: null,
    };
  }

  const tablesById = new Map(schema.tables.map((table) => [table.id, table]));
  for (const olderTable of older.schema.tables) {
    if (isRemoved("table", olderTable.id)) {
      const table = putBackTable(olderTable);
      schema.tables.push(table);
      const tableLayout = older.layout.tables[olderTable.id];
      if (tableLayout) {
        layout.tables[table.id] = { ...tableLayout };
      }
      continue;
    }
    const table = tablesById.get(olderTable.id);
    if (!table) {
      continue;
    }
    // A group is drawn around its tables, so a removed one keeps those now in no group.
    if (
      table.group_id === null &&
      olderTable.group_id !== null &&
      isRemoved("group", olderTable.group_id)
    ) {
      table.group_id = drawnGroupId(olderTable.group_id);
    }
    const columnIdsBefore: string[] = [];
    for (const column of olderTable.columns) {
      if (isRemoved("column", column.id, olderTable.id)) {
        insertAfterPrevious(table.columns, putBackColumn(column, olderTable.id), columnIdsBefore);
      }
      columnIdsBefore.push(drawnId("column", column.id, olderTable.id));
    }
  }

  const drawnEnd = (end: Relationship["from"]): Relationship["from"] => ({
    table_id: drawnId("table", end.table_id),
    column_ids: end.column_ids.map((columnId) => drawnId("column", columnId, end.table_id)),
  });
  for (const relationship of older.schema.relationships) {
    if (isRemoved("relationship", relationship.id)) {
      const id = putBackId("relationship", relationship.id);
      schema.relationships.push({
        ...relationship,
        id,
        from: drawnEnd(relationship.from),
        to: drawnEnd(relationship.to),
      });
      const relationshipLayout = older.layout.relationships[relationship.id];
      if (relationshipLayout) {
        layout.relationships[id] = { ...relationshipLayout };
      }
    }
  }
  for (const note of older.schema.notes) {
    if (isRemoved("note", note.id)) {
      const id = putBackId("note", note.id);
      schema.notes.push({ ...note, id, group_id: drawnGroupId(note.group_id) });
      const noteLayout = older.layout.notes[note.id];
      if (noteLayout) {
        layout.notes[id] = { ...noteLayout };
      }
    }
  }

  return {
    document,
    // Only a removed object can have another id, and the same key is never both: an object that
    // was added under a removed one's id would be a change of it.
    drawnIdOf: (object) => drawnId(object.kind, object.id, object.table_id),
  };
}
