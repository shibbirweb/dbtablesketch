// Render data: what the canvas and the image export draw (09-core-interface.md, Viewing). Three
// levels of detail, chosen by the UI: `full` (every column and the indexes), `keys` (primary and
// foreign key columns) and `compact` (name and color). `h` is always the table's full height, so
// a table keeps its place and size when the level changes; the canvas draws its own rows.
import type {
  ColumnRender,
  ColumnType,
  Detail,
  Diagram,
  GroupRender,
  Id,
  Index,
  NoteRender,
  Rect,
  RelationshipRender,
  RenderData,
  Table,
  TableRender,
} from "@dbtablesketch/core-protocol";

import { defaultViewOptions, indexEntryFor, type ViewOptions } from "./geometry";

/** What every render call needs once per document state: key columns and relationship counts. */
export class RenderContext {
  readonly foreignKeyColumns = new Set<Id>();
  readonly primaryKeyColumns = new Set<Id>();
  readonly relationshipCounts = new Map<Id, number>();
  private readonly enumNames = new Map<Id, string>();

  constructor(
    readonly document: Diagram,
    readonly view: ViewOptions = defaultViewOptions,
  ) {
    for (const relationship of document.schema.relationships) {
      for (const columnId of relationship.from.column_ids) {
        this.foreignKeyColumns.add(columnId);
      }
      const tableIds = new Set([relationship.from.table_id, relationship.to.table_id]);
      for (const tableId of tableIds) {
        this.relationshipCounts.set(tableId, (this.relationshipCounts.get(tableId) ?? 0) + 1);
      }
    }
    for (const table of document.schema.tables) {
      for (const column of table.columns) {
        if (column.primary_key) {
          this.primaryKeyColumns.add(column.id);
        }
      }
      for (const index of table.indexes) {
        if (index.kind === "primary") {
          for (const part of index.parts) {
            if ("column_id" in part) {
              this.primaryKeyColumns.add(part.column_id);
            }
          }
        }
      }
    }
    for (const namedEnum of document.schema.enums) {
      this.enumNames.set(namedEnum.id, namedEnum.name);
    }
  }

  /** A column type as people read it: `varchar(255)`, `enum('a', 'b')`, `text[]`, an enum's name. */
  formatType(type: ColumnType): string {
    const arraySuffix = "[]".repeat(type.array_dims);
    if ("enum_id" in type) {
      return `${this.enumNames.get(type.enum_id) ?? "enum"}${arraySuffix}`;
    }
    const values = type.values?.map((value) => `'${value.replaceAll("'", "''")}'`);
    const params = values ?? type.params.map(String);
    return `${type.name}${params.length > 0 ? `(${params.join(", ")})` : ""}${arraySuffix}`;
  }
}

function indexDisplayName(table: Table, index: Index): string {
  if (index.name) {
    return index.name;
  }
  const columnNames = index.parts.map((part) =>
    "column_id" in part
      ? (table.columns.find((column) => column.id === part.column_id)?.name ?? "column")
      : "expression",
  );
  const suffix = { index: "index", unique: "unique", primary: "pkey" }[index.kind];
  return [table.name, ...columnNames, suffix].join("_");
}

export function tableRender(
  context: RenderContext,
  table: Table,
  detail: Detail,
  isStub = false,
): TableRender {
  const entry = indexEntryFor(context.document, table.id, context.view)!;
  const collapsed = context.document.layout.tables[table.id]?.collapsed ?? false;
  const columns: ColumnRender[] = table.columns.map((column) => ({
    id: column.id,
    name: column.name,
    type: context.formatType(column.type),
    primary_key: context.primaryKeyColumns.has(column.id),
    foreign_key: context.foreignKeyColumns.has(column.id),
    unique: column.unique,
    nullable: column.nullable,
    has_comment: column.comment.length > 0,
    comment: column.comment,
  }));
  const shownColumns =
    detail === "full"
      ? columns
      : detail === "keys"
        ? columns.filter((column) => column.primary_key || column.foreign_key)
        : [];
  return {
    kind: "table",
    id: table.id,
    name: table.name,
    color: table.color,
    x: entry.x,
    y: entry.y,
    w: entry.w,
    h: entry.h,
    collapsed,
    column_count: table.columns.length,
    relationship_count: context.relationshipCounts.get(table.id) ?? 0,
    has_comment: table.comment.length > 0,
    comment: table.comment,
    group_id: table.group_id,
    columns: shownColumns,
    indexes:
      detail === "full"
        ? table.indexes.map((index) => ({
            id: index.id,
            name: indexDisplayName(table, index),
            kind: index.kind,
          }))
        : [],
    ...(isStub ? { stub: true as const } : {}),
  };
}

export function relationshipRender(
  context: RenderContext,
  relationshipId: Id,
): RelationshipRender | null {
  const relationship = context.document.schema.relationships.find(
    (candidate) => candidate.id === relationshipId,
  );
  if (!relationship) {
    return null;
  }
  return {
    kind: "relationship",
    id: relationship.id,
    name: relationship.name,
    relationship_kind: relationship.kind,
    from: { table_id: relationship.from.table_id, column_id: relationship.from.column_ids[0]! },
    to: { table_id: relationship.to.table_id, column_id: relationship.to.column_ids[0]! },
    from_optional: relationship.from_optional,
    to_optional: relationship.to_optional,
    color: relationship.color,
  };
}

function groupRender(context: RenderContext, groupId: Id): GroupRender | null {
  const group = context.document.schema.groups.find((candidate) => candidate.id === groupId);
  const entry = indexEntryFor(context.document, groupId);
  if (!group || !entry) {
    return null;
  }
  return {
    kind: "group",
    id: group.id,
    name: group.name,
    color: group.color,
    x: entry.x,
    y: entry.y,
    w: entry.w,
    h: entry.h,
    collapsed: context.document.layout.groups[groupId]?.collapsed ?? false,
  };
}

function noteRender(context: RenderContext, noteId: Id): NoteRender | null {
  const note = context.document.schema.notes.find((candidate) => candidate.id === noteId);
  const entry = indexEntryFor(context.document, noteId);
  if (!note || !entry) {
    return null;
  }
  return {
    kind: "note",
    id: note.id,
    content: note.content,
    color: note.color,
    font_size: note.font_size,
    x: entry.x,
    y: entry.y,
    w: entry.w,
    h: entry.h,
  };
}

function intersects(box: { x: number; y: number; w: number; h: number }, rect: Rect): boolean {
  return (
    box.x <= rect.x + rect.w &&
    box.x + box.w >= rect.x &&
    box.y <= rect.y + rect.h &&
    box.y + box.h >= rect.y
  );
}

/**
 * Render data for a set of tables, groups and notes, plus every relationship touching those
 * tables. With `withStubs`, a relationship's far table outside the set comes along as compact
 * render data marked `stub` (the canvas needs both ends to draw a line); without it, only
 * relationships between tables in the set are included (image export).
 */
export function renderObjects(
  context: RenderContext,
  objectIds: ReadonlySet<Id>,
  detail: Detail,
  withStubs: boolean,
): RenderData[] {
  const document = context.document;
  const render: RenderData[] = [];
  for (const group of document.schema.groups) {
    if (objectIds.has(group.id)) {
      const groupData = groupRender(context, group.id);
      if (groupData) {
        render.push(groupData);
      }
    }
  }
  const tablesById = new Map(document.schema.tables.map((table) => [table.id, table]));
  for (const table of document.schema.tables) {
    if (objectIds.has(table.id)) {
      render.push(tableRender(context, table, detail));
    }
  }
  for (const note of document.schema.notes) {
    if (objectIds.has(note.id)) {
      const noteData = noteRender(context, note.id);
      if (noteData) {
        render.push(noteData);
      }
    }
  }
  const stubIds = new Set<Id>();
  for (const relationship of document.schema.relationships) {
    const hasFrom = objectIds.has(relationship.from.table_id);
    const hasTo = objectIds.has(relationship.to.table_id);
    if (!(withStubs ? hasFrom || hasTo : hasFrom && hasTo)) {
      continue;
    }
    for (const farTableId of [relationship.from.table_id, relationship.to.table_id]) {
      if (!objectIds.has(farTableId) && !stubIds.has(farTableId)) {
        stubIds.add(farTableId);
        const farTable = tablesById.get(farTableId);
        if (farTable) {
          render.push(tableRender(context, farTable, "compact", true));
        }
      }
    }
    render.push(relationshipRender(context, relationship.id)!);
  }
  return render;
}

/** Tables, groups and notes whose box meets the rectangle, and the groups of those members. */
export function objectsInRect(
  document: Diagram,
  rect: Rect,
  view: ViewOptions = defaultViewOptions,
): Set<Id> {
  const inside = new Set<Id>();
  const objects = [
    ...document.schema.tables.map((table) => ({ id: table.id, group: table.group_id })),
    ...document.schema.notes.map((note) => ({ id: note.id, group: note.group_id })),
    ...document.schema.groups.map((group) => ({ id: group.id, group: null })),
  ];
  for (const object of objects) {
    const entry = indexEntryFor(document, object.id, view);
    if (entry && intersects(entry, rect)) {
      inside.add(object.id);
      if (object.group) {
        inside.add(object.group);
      }
    }
  }
  return inside;
}
