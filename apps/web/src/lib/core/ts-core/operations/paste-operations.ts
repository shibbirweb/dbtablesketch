// `objects.paste`: recreates a clipboard payload (../clipboard.ts) at a position with new ids. A
// pasted table whose name is taken gets `_copy` (then `_copy_2`, ...); enums and schemas join the
// ones with the same name in this diagram, or are added. With `renames_clashes` (Keep both of our own
// files, IM-11.2) an enum or group whose name is taken gets `_copy` as tables do. Types are kept as
// they were copied; a default that casts to an enum follows the name the enum has here.
import type {
  Column,
  ColumnType,
  Enum,
  Group,
  Id,
  Note,
  Relationship,
  RelationshipLayout,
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
import { isDefaultSchemaName, schemaNameKey } from "../schema-names";
import { nameKey } from "../validation/validation-rule";
import { withCompleteIdentity } from "../identity-columns";
import { columnDefaultWithRenamedEnum, enumTypeName, type EnumTypeName } from "./enum-casts";
import type { OperationContext, OperationHandlers } from "./operation-context";
import { requireEnd } from "./relationship-operations";
import { copyTableName, freeCopyName, requirePosition, uniqueTableName } from "./table-operations";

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

type PasteOptions = {
  namesCopies: boolean;
  renamesClashes: boolean;
  linksToDiagram: readonly unknown[];
};

function pasteObjects(
  payload: ClipboardPayload,
  position: { x: number; y: number },
  context: OperationContext,
  { namesCopies, renamesClashes, linksToDiagram }: PasteOptions,
): void {
  const { document, recorder, change, newId } = context;
  const schema = document.schema;
  const idMap = new Map<Id, Id>();
  const mapped = (id: Id) => idMap.get(id) ?? id;

  /** Copied schemas named as this diagram's default schema, which a diagram writes as none. */
  const defaultSchemaIds = new Set<Id>();
  const schemaFor = (schemaId: Id | null) =>
    schemaId && !defaultSchemaIds.has(schemaId) ? mapped(schemaId) : null;
  for (const namespace of payload.schema.schemas) {
    if (isDefaultSchemaName(document.dialect, namespace.name)) {
      defaultSchemaIds.add(namespace.id);
      continue;
    }
    const key = schemaNameKey(document.dialect, namespace.name);
    const existing = schema.schemas.find(
      (candidate) => schemaNameKey(document.dialect, candidate.name) === key,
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
  /** The name each copied enum had and the one it has here, by its copied id. */
  const enumNames = new Map<Id, { before: EnumTypeName; after: EnumTypeName }>();
  const namespacesOfPayload = [...payload.schema.schemas, ...schema.schemas];
  const enumNamesOfPayload = new Set(payload.schema.enums.map((namedEnum) => namedEnum.name));
  for (const namedEnum of payload.schema.enums) {
    const schemaId = schemaFor(namedEnum.schema_id);
    const inSchema = schema.enums.filter((candidate) => candidate.schema_id === schemaId);
    // Case does not tell two enums apart, unless the payload has both: PostgreSQL's `"Mood"` and
    // `mood` (#461).
    const existing =
      inSchema.find((candidate) => candidate.name === namedEnum.name) ??
      inSchema.find(
        (candidate) =>
          nameKey(candidate.name) === nameKey(namedEnum.name) &&
          !enumNamesOfPayload.has(candidate.name),
      );
    if (existing && !renamesClashes) {
      idMap.set(namedEnum.id, existing.id);
      enumNames.set(namedEnum.id, {
        before: enumTypeName(namedEnum, namespacesOfPayload),
        after: enumTypeName(existing, schema.schemas),
      });
    } else {
      const added: Enum = {
        ...structuredClone(namedEnum),
        id: newId(),
        schema_id: schemaId,
        name: existing
          ? freeCopyName(
              new Set(inSchema.map((candidate) => nameKey(candidate.name))),
              namedEnum.name,
            )
          : namedEnum.name,
      };
      idMap.set(namedEnum.id, added.id);
      enumNames.set(namedEnum.id, {
        before: enumTypeName(namedEnum, namespacesOfPayload),
        after: enumTypeName(added, schema.schemas),
      });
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
  // A hand-shaped line's runs are canvas positions, so they move too; a bend is relative.
  const shiftLine = (layout: RelationshipLayout): RelationshipLayout =>
    layout.route
      ? {
          ...structuredClone(layout),
          route: {
            ...layout.route,
            vertical_xs: layout.route.vertical_xs.map((x) => shift({ x, y: 0 }).x),
            horizontal_ys: layout.route.horizontal_ys.map((y) => shift({ x: 0, y }).y),
          },
        }
      : structuredClone(layout);

  for (const copied of payload.schema.groups) {
    checkFields(copied, { id: isNonEmptyText, ...groupFieldChecks }, "objects.paste group");
    const group: Group = { ...structuredClone(copied), id: newId() };
    if (renamesClashes) {
      const taken = new Set(schema.groups.map((candidate) => nameKey(candidate.name)));
      group.name = freeCopyName(taken, group.name);
    }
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
    const remapDefault = (column: Column): Column["default"] => {
      const names = "enum_id" in column.type ? enumNames.get(column.type.enum_id) : undefined;
      return names
        ? columnDefaultWithRenamedEnum(column.default, names.before, names.after)
        : column.default;
    };
    const columns: Column[] = source.columns.map((column) => ({
      ...withCompleteIdentity(column, document.dialect),
      id: mapped(column.id),
      type: remapType(column.type),
      default: remapDefault(column),
      checks: column.checks.map((check) => ({ ...check, id: newId() })),
    }));
    const schemaId = schemaFor(source.schema_id);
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
      recorder.setField(document.layout.relationships, relationship.id, shiftLine(layout));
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
    if (operation.renames_clashes !== undefined && typeof operation.renames_clashes !== "boolean") {
      throw new CoreFailure("invalid_op", "objects.paste: renames_clashes must be true or false");
    }
    const links = operation.links_to_diagram ?? [];
    if (!Array.isArray(links)) {
      throw new CoreFailure("invalid_op", "objects.paste: links_to_diagram must be a list");
    }
    const payload = readPayload(operation.json);
    pasteObjects(payload, position, context, {
      namesCopies: operation.name_copies === true,
      renamesClashes: operation.renames_clashes === true,
      linksToDiagram: links,
    });
  },
};
