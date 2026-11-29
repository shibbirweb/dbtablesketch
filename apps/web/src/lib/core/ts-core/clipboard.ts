// The clipboard payload (09-core-interface.md, `clipboard.copy` and `objects.paste`): copied
// tables, groups and notes with everything they need, as our own JSON, so a paste in any diagram
// recreates them exactly. A copied group brings its members; relationships come along when both
// of their tables are copied; enums and schemas the copies use come along too.
import type { Diagram, Id, Layout, SchemaSection } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "./core-failure";
import { collectObjectIds } from "./document-lookup";

export const clipboardFormat = "dbtablesketch-clipboard";
export const clipboardFormatVersion = 1;

export type ClipboardPayload = {
  format: typeof clipboardFormat;
  format_version: number;
  dialect: Diagram["dialect"];
  schema: SchemaSection;
  layout: Layout;
};

export function buildClipboard(
  document: Diagram,
  ids: readonly Id[],
  requestType = "clipboard.copy",
): ClipboardPayload {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new CoreFailure("invalid_request", `${requestType} needs at least one id`);
  }
  const known = collectObjectIds(document);
  const groupIds = new Set<Id>();
  const tableIds = new Set<Id>();
  const noteIds = new Set<Id>();
  for (const id of ids) {
    const kind = known.get(id);
    if (!kind) {
      throw new CoreFailure("not_found", `Object ${id} does not exist`, { id });
    }
    if (kind === "group") {
      groupIds.add(id);
    } else if (kind === "table") {
      tableIds.add(id);
    } else if (kind === "note") {
      noteIds.add(id);
    }
  }
  const schema = document.schema;
  for (const table of schema.tables) {
    if (table.group_id && groupIds.has(table.group_id)) {
      tableIds.add(table.id);
    }
  }
  for (const note of schema.notes) {
    if (note.group_id && groupIds.has(note.group_id)) {
      noteIds.add(note.id);
    }
  }
  const tables = schema.tables.filter((table) => tableIds.has(table.id));
  const usedEnumIds = new Set(
    tables.flatMap((table) =>
      table.columns.flatMap((column) => ("enum_id" in column.type ? [column.type.enum_id] : [])),
    ),
  );
  const enums = schema.enums.filter((namedEnum) => usedEnumIds.has(namedEnum.id));
  const usedSchemaIds = new Set(
    [...tables, ...enums].flatMap((object) => (object.schema_id ? [object.schema_id] : [])),
  );
  const pick = <Entry>(map: Record<Id, Entry>, keep: Set<Id>) =>
    Object.fromEntries(Object.entries(map).filter(([id]) => keep.has(id)));
  const relationships = schema.relationships.filter(
    (relationship) =>
      tableIds.has(relationship.from.table_id) && tableIds.has(relationship.to.table_id),
  );
  return structuredClone({
    format: clipboardFormat,
    format_version: clipboardFormatVersion,
    dialect: document.dialect,
    schema: {
      schemas: schema.schemas.filter((namespace) => usedSchemaIds.has(namespace.id)),
      enums,
      tables,
      relationships,
      groups: schema.groups.filter((group) => groupIds.has(group.id)),
      notes: schema.notes.filter((note) => noteIds.has(note.id)),
    },
    layout: {
      tables: pick(document.layout.tables, tableIds),
      groups: pick(document.layout.groups, groupIds),
      notes: pick(document.layout.notes, noteIds),
      relationships: pick(
        document.layout.relationships,
        new Set(relationships.map((relationship) => relationship.id)),
      ),
    },
  });
}
