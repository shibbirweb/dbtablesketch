// The design preview's diagram beside a real core's while its code is shown. The preview keeps less
// than a document (one column at each end of a line, no comment of a relationship), so what it did not change is
// taken from the core's document, and only what the code changed is taken over from there.
import type { Diagram } from "@dbtablesketch/core-protocol";

import type { PreviewDiagram, PreviewDiagramCopy } from "./preview-diagram.svelte.ts";
import { documentFromSample, documentGroupId } from "./preview-document.ts";
import { previewObjectsFromDocument } from "./preview-objects.ts";

type WithId = { id: string };
type Schema = Diagram["schema"];

function isSame(first: unknown, second: unknown): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

function byId<Item extends WithId>(items: readonly Item[]): Map<string, Item> {
  return new Map(items.map((item) => [item.id, item]));
}

/** The preview's diagram as a document of the current file format. */
export function previewDocument(diagram: PreviewDiagram): Diagram {
  const { dialect, tables, relationships, groups, notes, enums, schemas, settings } = diagram;
  const document = documentFromSample(
    { dialect, tables, relationships, groups, notes, enums, schemas },
    { id: "design-preview", name: settings.name, description: settings.description },
  );
  return {
    ...document,
    settings: { ...document.settings, code_relationships: settings.codeRelationships },
  };
}

/** The object as the preview has it now, with what the preview did not change from the core's. */
function mergedObject<Item extends WithId>(
  current: Item,
  last: Item | undefined,
  core: Item,
): Item {
  const merged = { ...core };
  for (const field of Object.keys(current) as (keyof Item)[]) {
    if (last && isSame(current[field], last[field])) {
      continue;
    }
    if (field === "columns") {
      type WithColumns = { columns: WithId[] };
      const columns = mergedObjects(
        (current as unknown as WithColumns).columns,
        (last as unknown as WithColumns | undefined)?.columns ?? [],
        (core as unknown as WithColumns).columns,
      );
      (merged as unknown as WithColumns).columns = columns;
    } else {
      merged[field] = current[field];
    }
  }
  return merged;
}

function mergedObjects<Item extends WithId>(
  current: readonly Item[],
  last: readonly Item[],
  core: readonly Item[],
): Item[] {
  const lastById = byId(last);
  const coreById = byId(core);
  return current.map((object) => {
    const coreObject = coreById.get(object.id);
    return coreObject ? mergedObject(object, lastById.get(object.id), coreObject) : object;
  });
}

/** The preview's document with everything of the core's that the preview cannot hold. */
export function withCoreDetails(current: Diagram, last: Diagram, core: Diagram): Diagram {
  const merged = <Kind extends keyof Schema>(kind: Kind) =>
    mergedObjects<WithId>(
      current.schema[kind],
      last.schema[kind],
      core.schema[kind],
    ) as Schema[Kind];
  const tables = merged("tables");
  const columnIds = new Set(tables.flatMap((table) => table.columns.map(({ id }) => id)));
  const lastRelationships = byId(last.schema.relationships);
  // The preview has no line for these; they stay while their columns do.
  const hiddenRelationships = core.schema.relationships.filter(
    (relationship) =>
      !lastRelationships.has(relationship.id) &&
      [...relationship.from.column_ids, ...relationship.to.column_ids].every((id) =>
        columnIds.has(id),
      ),
  );
  return {
    ...current,
    schema: {
      schemas: merged("schemas"),
      enums: merged("enums"),
      tables,
      relationships: [...merged("relationships"), ...hiddenRelationships],
      groups: merged("groups"),
      notes: merged("notes"),
    },
  };
}

/** The ids of the objects that are new or other in `after`. */
export function changedObjectIds(before: Diagram, after: Diagram): Set<string> {
  const changedIds = new Set<string>();
  for (const kind of Object.keys(after.schema) as (keyof Schema)[]) {
    const beforeById = byId<WithId>(before.schema[kind]);
    for (const object of after.schema[kind]) {
      if (!isSame(object, beforeById.get(object.id))) {
        changedIds.add(object.id);
      }
    }
  }
  // A column shows the name of its enum.
  for (const table of after.schema.tables) {
    if (table.columns.some(({ type }) => "enum_id" in type && changedIds.has(type.enum_id))) {
      changedIds.add(table.id);
    }
  }
  return changedIds;
}

/**
 * What the preview shows once the code changed the core's document from `before` to `after`: its own
 * objects where the code left them, and the core's elsewhere, where the preview had put them. Null
 * when the code says the same as before.
 */
export function previewContentsAfterCode(
  diagram: PreviewDiagram,
  before: Diagram,
  after: Diagram,
): Partial<PreviewDiagramCopy> | null {
  const isNamedAnew = before.name !== after.name || before.description !== after.description;
  if (isSame(before.schema, after.schema) && !isNamedAnew) {
    return null;
  }
  const changedIds = changedObjectIds(before, after);
  const read = previewObjectsFromDocument(after, [...changedIds]);
  const previewGroupIds = new Map(
    diagram.groups.map((group) => [documentGroupId(diagram.tables, group.id), group.id]),
  );
  const previewGroupId = (groupId: string) => previewGroupIds.get(groupId) ?? groupId;

  function shown<Item extends WithId>(
    documentObjects: readonly WithId[],
    existing: readonly Item[],
    readObjects: readonly Item[],
    kept: (object: Item) => Partial<Item>,
    previewIdOf: (id: string) => string = (id) => id,
  ): Item[] {
    const existingById = byId(existing);
    const readById = byId(readObjects);
    return documentObjects.flatMap(({ id }) => {
      const previewId = previewIdOf(id);
      const existingObject = existingById.get(previewId);
      const readObject = readById.get(id);
      if (!changedIds.has(id)) {
        return existingObject ? [existingObject] : [];
      }
      return readObject
        ? [{ ...readObject, id: previewId, ...(existingObject ? kept(existingObject) : {}) }]
        : [];
    });
  }

  const { schema } = after;
  const colorsBefore = new Map(before.schema.tables.map(({ id, color }) => [id, color]));
  const colorsAfter = new Map(schema.tables.map(({ id, color }) => [id, color]));
  const readTables = read.tables.map((table) =>
    table.groupId ? { ...table, groupId: previewGroupId(table.groupId) } : table,
  );
  return {
    tables: shown(schema.tables, diagram.tables, readTables, (table) => ({
      x: table.x,
      y: table.y,
      width: table.width,
      isCollapsed: table.isCollapsed,
      isLocked: table.isLocked,
      // A color of its own stays, since the preview has names for some only.
      ...(colorsBefore.get(table.id) === colorsAfter.get(table.id) ? { color: table.color } : {}),
    })),
    relationships: shown(
      schema.relationships,
      diagram.relationships,
      read.relationships,
      ({ bend, route, isFlowReversed }) => ({ bend, route, isFlowReversed }),
    ),
    groups: shown(schema.groups, diagram.groups, read.groups, () => ({}), previewGroupId),
    notes: shown(schema.notes, diagram.notes, read.notes, ({ x, y, width, height }) => ({
      x,
      y,
      width,
      height,
    })),
    enums: shown(schema.enums, diagram.enums, read.enums, () => ({})),
    schemas: shown(schema.schemas, diagram.schemas, read.schemas, () => ({})),
    ...(isNamedAnew
      ? {
          settings: { ...diagram.settings, name: after.name, description: after.description },
        }
      : {}),
  };
}
