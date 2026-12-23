// `objects.paste`: recreates a clipboard payload (../clipboard.ts) at a position with new ids. A
// pasted table whose name is taken gets `_copy` (then `_copy_2`, ...); enums and schemas join the
// ones with the same name in this diagram, or are added. Types are kept as they were copied.
import type {
  Column,
  ColumnType,
  Enum,
  Group,
  Id,
  Note,
  Relationship,
  Table,
} from "@dbtablesketch/core-protocol";

import { clipboardFormat, type ClipboardPayload } from "../clipboard";
import { CoreFailure } from "../core-failure";
import { buildRelationship, buildTable } from "../defaults";
import {
  checkFields,
  groupFieldChecks,
  isNonEmptyText,
  isRecord,
  noteFieldChecks,
} from "../field-checks";
import { nameKey } from "../validation/validation-rule";
import type { OperationContext, OperationHandlers } from "./operation-context";
import { requireEnd } from "./relationship-operations";
import { copyTableName, requirePosition, uniqueTableName } from "./table-operations";

function readPayload(json: unknown): ClipboardPayload {
  let payload: unknown;
  try {
    payload = typeof json === "string" ? JSON.parse(json) : null;
  } catch {
    payload = null;
  }
  if (
    !isRecord(payload) ||
    payload.format !== clipboardFormat ||
    !isRecord(payload.schema) ||
    !isRecord(payload.layout)
  ) {
    throw new CoreFailure(
      "invalid_op",
      "objects.paste: json is not a DBTableSketch clipboard payload",
    );
  }
  const schema = payload.schema;
  for (const key of ["schemas", "enums", "tables", "relationships", "groups", "notes"]) {
    if (!Array.isArray(schema[key])) {
      throw new CoreFailure("invalid_op", `objects.paste: the payload has no ${key} list`);
    }
  }
  return payload as ClipboardPayload;
}

function pasteObjects(
  payload: ClipboardPayload,
  position: { x: number; y: number },
  context: OperationContext,
  namesCopies: boolean,
  linksToDiagram: readonly unknown[],
): void {
  const { document, recorder, change, newId } = context;
  const schema = document.schema;
  const idMap = new Map<Id, Id>();
  const mapped = (id: Id) => idMap.get(id) ?? id;

  for (const namespace of payload.schema.schemas) {
    const existing = schema.schemas.find(
      (candidate) => nameKey(candidate.name) === nameKey(namespace.name),
    );
    if (existing) {
      idMap.set(namespace.id, existing.id);
    } else {
      const added = { id: newId(), name: namespace.name, comment: namespace.comment ?? "" };
      idMap.set(namespace.id, added.id);
      recorder.insertAt(schema.schemas, schema.schemas.length, added);
      change.touch(added.id);
    }
  }
  for (const namedEnum of payload.schema.enums) {
    const schemaId = namedEnum.schema_id ? mapped(namedEnum.schema_id) : null;
    const existing = schema.enums.find(
      (candidate) =>
        candidate.schema_id === schemaId && nameKey(candidate.name) === nameKey(namedEnum.name),
    );
    if (existing) {
      idMap.set(namedEnum.id, existing.id);
    } else {
      const added: Enum = { ...structuredClone(namedEnum), id: newId(), schema_id: schemaId };
      idMap.set(namedEnum.id, added.id);
      recorder.insertAt(schema.enums, schema.enums.length, added);
      change.touch(added.id);
    }
  }

  const layouts = [
    ...Object.values(payload.layout.tables ?? {}),
    ...Object.values(payload.layout.groups ?? {}),
    ...Object.values(payload.layout.notes ?? {}),
  ];
  const left = Math.min(...layouts.map((layout) => layout.x));
  const top = Math.min(...layouts.map((layout) => layout.y));
  const shift = (layout: { x: number; y: number }) => ({
    x: position.x + layout.x - (Number.isFinite(left) ? left : 0),
    y: position.y + layout.y - (Number.isFinite(top) ? top : 0),
  });

  for (const copied of payload.schema.groups) {
    checkFields(copied, { id: isNonEmptyText, ...groupFieldChecks }, "objects.paste group");
    const group: Group = { ...structuredClone(copied), id: newId() };
    idMap.set(copied.id, group.id);
    recorder.insertAt(schema.groups, schema.groups.length, group);
    const layout = payload.layout.groups?.[copied.id];
    if (layout) {
      recorder.setField(document.layout.groups, group.id, {
        ...structuredClone(layout),
        ...shift(layout),
      });
    }
    change.touch(group.id);
  }

  const groupFor = (groupId: Id | null) => {
    if (!groupId) {
      return null;
    }
    if (idMap.has(groupId)) {
      return idMap.get(groupId)!;
    }
    return schema.groups.some((group) => group.id === groupId) ? groupId : null;
  };

  for (const copied of payload.schema.tables) {
    const source = buildTable(copied, "objects.paste table", document.settings.default_column_type);
    const tableId = newId();
    idMap.set(source.id, tableId);
    for (const column of source.columns) {
      idMap.set(column.id, newId());
    }
    const remapType = (type: ColumnType): ColumnType =>
      "enum_id" in type ? { ...type, enum_id: mapped(type.enum_id) } : type;
    const columns: Column[] = source.columns.map((column) => ({
      ...column,
      id: mapped(column.id),
      type: remapType(column.type),
      checks: column.checks.map((check) => ({ ...check, id: newId() })),
    }));
    const schemaId = source.schema_id ? mapped(source.schema_id) : null;
    const table: Table = {
      ...source,
      id: tableId,
      schema_id: schemaId,
      name: namesCopies
        ? copyTableName(document, schemaId, source.name)
        : uniqueTableName(document, schemaId, source.name),
      group_id: groupFor(source.group_id),
      columns,
      indexes: source.indexes.map((index) => ({
        ...index,
        id: newId(),
        parts: index.parts.map((part) =>
          "column_id" in part ? { ...part, column_id: mapped(part.column_id) } : part,
        ),
      })),
      checks: source.checks.map((check) => ({ ...check, id: newId() })),
      records: source.records
        ? {
            columns: source.records.columns.map(mapped),
            rows: structuredClone(source.records.rows),
          }
        : null,
    };
    recorder.insertAt(schema.tables, schema.tables.length, table);
    const layout = payload.layout.tables?.[copied.id] ?? {
      x: 0,
      y: 0,
      width: 240,
      collapsed: false,
      locked: false,
    };
    // A pasted table is never locked (TB-14.1), whatever the copied one was.
    recorder.setField(document.layout.tables, table.id, {
      ...structuredClone(layout),
      ...shift(layout),
      locked: false,
    });
    change.touch(table.id, ...columns.map((column) => column.id));
  }

  for (const copied of payload.schema.relationships) {
    const source = buildRelationship(copied, "objects.paste relationship");
    const ends = [source.from, source.to].map((end) => ({
      table_id: mapped(end.table_id),
      column_ids: end.column_ids.map(mapped),
    }));
    const relationship: Relationship = { ...source, id: newId(), from: ends[0]!, to: ends[1]! };
    recorder.insertAt(schema.relationships, schema.relationships.length, relationship);
    const layout = payload.layout.relationships?.[copied.id];
    if (layout) {
      recorder.setField(document.layout.relationships, relationship.id, structuredClone(layout));
    }
    change.touch(relationship.id);
  }
  // An import's foreign keys to tables already here (IM-13): only `from` is a pasted table.
  for (const link of linksToDiagram) {
    const source = buildRelationship(link, "objects.paste link");
    const relationship: Relationship = {
      ...source,
      id: newId(),
      from: {
        table_id: mapped(source.from.table_id),
        column_ids: source.from.column_ids.map(mapped),
      },
    };
    requireEnd(document, relationship.from, "from");
    requireEnd(document, relationship.to, "to");
    recorder.insertAt(schema.relationships, schema.relationships.length, relationship);
    change.touch(relationship.id, relationship.to.table_id);
  }

  for (const copied of payload.schema.notes) {
    checkFields(copied, { id: isNonEmptyText, ...noteFieldChecks }, "objects.paste note");
    const note: Note = {
      ...structuredClone(copied),
      id: newId(),
      group_id: groupFor(copied.group_id),
    };
    recorder.insertAt(schema.notes, schema.notes.length, note);
    const layout = payload.layout.notes?.[copied.id];
    if (layout) {
      recorder.setField(document.layout.notes, note.id, {
        ...structuredClone(layout),
        ...shift(layout),
      });
    }
    change.touch(note.id);
  }
  change.markSchemaChanged();
}

export const pasteOperations: OperationHandlers = {
  "objects.paste": (operation, context) => {
    const position = requirePosition(operation.position, "objects.paste");
    if (!position) {
      throw new CoreFailure("invalid_op", "objects.paste needs a position");
    }
    if (operation.name_copies !== undefined && typeof operation.name_copies !== "boolean") {
      throw new CoreFailure("invalid_op", "objects.paste: name_copies must be true or false");
    }
    const links = operation.links_to_diagram ?? [];
    if (!Array.isArray(links)) {
      throw new CoreFailure("invalid_op", "objects.paste: links_to_diagram must be a list");
    }
    const payload = readPayload(operation.json);
    pasteObjects(payload, position, context, operation.name_copies === true, links);
  },
};
