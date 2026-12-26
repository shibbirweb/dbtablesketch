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
  NoteRender,
  Rect,
  Relationship,
  RelationshipLayout,
  RelationshipRender,
  RenderData,
  Table,
  TableRender,
} from "@dbtablesketch/core-protocol";

import { defaultViewOptions, indexEntryFor, type ViewOptions } from "./geometry";
import { shownIdentity } from "./identity-columns";
import { indexDisplayName } from "./index-names";

/** What every render call needs once per document state: key columns and relationship counts. */
export class RenderContext {
  readonly foreignKeyColumns = new Set<Id>();
  readonly primaryKeyColumns = new Set<Id>();
  /** Columns that alone make a plain index: the Index key type (IX-01). */
  readonly indexedColumns = new Set<Id>();
  readonly relationshipCounts = new Map<Id, number>();
  private readonly enumNames = new Map<Id, string>();
  private readonly enumValues = new Map<Id, string[]>();
  /** MySQL and MariaDB write `unsigned` after a number type. */
  private get isMysql(): boolean {
    return this.document.dialect === "mysql" || this.document.dialect === "mariadb";
  }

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
        const [onlyPart] = index.parts;
        if (
          index.kind === "index" &&
          index.parts.length === 1 &&
          onlyPart &&
          "column_id" in onlyPart
        ) {
          this.indexedColumns.add(onlyPart.column_id);
        }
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
      this.enumValues.set(
        namedEnum.id,
        namedEnum.values.map((value) => value.name),
      );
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

  /**
   * The type as the canvas shows it, as the design preview writes it: inline enum values without
   * spaces, and `enum()` for an enum without values yet.
   */
  canvasType(type: ColumnType, isUnsigned = false): string {
    // MySQL writes `unsigned` after a number type (CO-08), as the preview shows it.
    const unsigned = isUnsigned && this.isMysql ? "\u00a0unsigned" : "";
    if ("enum_id" in type || !type.values) {
      return `${this.formatType(type)}${unsigned}`;
    }
    const values = type.values.map((value) => `'${value.replaceAll("'", "''")}'`);
    return `${type.name}(${values.join(",")})${"[]".repeat(type.array_dims)}`;
  }

  /** An enum or set column's values, its own or its named enum's; null for other types. */
  enumValuesOf(type: ColumnType): string[] | null {
    if ("enum_id" in type) {
      return this.enumValues.get(type.enum_id) ?? [];
    }
    return type.values ? [...type.values] : null;
  }
}

export function tableRender(
  context: RenderContext,
  table: Table,
  detail: Detail,
  isStub = false,
): TableRender {
  const entry = indexEntryFor(context.document, table.id, context.view)!;
  const collapsed = context.document.layout.tables[table.id]?.collapsed ?? false;
  const columns: ColumnRender[] = table.columns.map((column) => {
    const identity = shownIdentity(column, context.document.dialect);
    return {
      id: column.id,
      name: column.name,
      type: context.canvasType(column.type, column.unsigned),
      primary_key: context.primaryKeyColumns.has(column.id),
      foreign_key: context.foreignKeyColumns.has(column.id),
      unique: column.unique,
      indexed: context.indexedColumns.has(column.id),
      nullable: column.nullable,
      has_comment: column.comment.length > 0,
      comment: column.comment,
      enum_values: context.enumValuesOf(column.type),
      auto_increment: column.auto_increment || identity !== null,
      ...(identity ? { identity } : {}),
      default: structuredClone(column.default),
      checks: column.checks.map((check) => check.expression),
    };
  });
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
    schema_name: entry.schema_name,
    color: table.color,
    x: entry.x,
    y: entry.y,
    w: entry.w,
    h: entry.h,
    collapsed,
    locked: entry.locked,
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
  relationship: Relationship,
): RelationshipRender {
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
    bend: structuredClone(context.document.layout.relationships[relationship.id]?.bend ?? null),
    route: structuredClone(context.document.layout.relationships[relationship.id]?.route ?? null),
    flow_reversed: context.document.layout.relationships[relationship.id]?.flow_reversed === true,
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
 * How far a line may run outside the box around its two tables, its bend and its stored runs:
 * the straight run out of a table and a self-reference's reach, rounded up, as the canvas's
 * `routeReach` (`flow-elements.ts`).
 */
const routeReach = 64;

/**
 * A box every point of a relationship's line lies in: the box around its two tables and its
 * stored runs (RL-12), grown by the route's reach and by the bend's offset (RL-09.2), as the
 * canvas bounds its plain lines.
 */
function relationshipSpan(from: Rect, to: Rect, layout: RelationshipLayout | undefined): Rect {
  const bendX = Math.abs(layout?.bend?.dx ?? 0);
  const bendY = Math.abs(layout?.bend?.dy ?? 0);
  const runXs = layout?.route?.vertical_xs ?? [];
  const runYs = layout?.route?.horizontal_ys ?? [];
  const left = Math.min(from.x, to.x, ...runXs) - routeReach - bendX;
  const right = Math.max(from.x + from.w, to.x + to.w, ...runXs) + routeReach + bendX;
  const top = Math.min(from.y, to.y, ...runYs) - routeReach - bendY;
  const bottom = Math.max(from.y + from.h, to.y + to.h, ...runYs) + routeReach + bendY;
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/**
 * Render data for a set of tables, groups and notes, plus every relationship touching those
 * tables. With `withStubs`, a relationship's far table outside the set comes along as compact
 * render data marked `stub` (the canvas needs both ends to draw a line), and a relationship in
 * the set (its line crosses the view, CV-03.3) comes along with both its tables as stubs;
 * without it, only relationships between tables in the set are included (image export).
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
    const isIncluded = withStubs
      ? hasFrom || hasTo || objectIds.has(relationship.id)
      : hasFrom && hasTo;
    if (!isIncluded) {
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
    // The relationship itself, not its id: a lookup per line grows with the square of their count.
    render.push(relationshipRender(context, relationship));
  }
  return render;
}

/**
 * Tables, groups and notes whose box meets the rectangle, the groups of those members, and the
 * relationships with neither table among them whose line crosses the rectangle (CV-03.3). The
 * work grows with the number of objects and relationships, once per call.
 */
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
  const tableBoxes = new Map<Id, Rect>();
  for (const object of objects) {
    const entry = indexEntryFor(document, object.id, view);
    if (!entry) {
      continue;
    }
    if (intersects(entry, rect)) {
      inside.add(object.id);
      if (object.group) {
        inside.add(object.group);
      }
    }
    if (entry.kind === "table" && !tableBoxes.has(object.id)) {
      tableBoxes.set(object.id, { x: entry.x, y: entry.y, w: entry.w, h: entry.h });
    }
  }
  for (const relationship of document.schema.relationships) {
    const fromTableId = relationship.from.table_id;
    const toTableId = relationship.to.table_id;
    if (inside.has(fromTableId) || inside.has(toTableId)) {
      continue;
    }
    const fromBox = tableBoxes.get(fromTableId);
    const toBox = tableBoxes.get(toTableId);
    if (!fromBox || !toBox) {
      continue;
    }
    const layout = document.layout.relationships[relationship.id];
    if (intersects(relationshipSpan(fromBox, toBox, layout), rect)) {
      inside.add(relationship.id);
    }
  }
  return inside;
}
