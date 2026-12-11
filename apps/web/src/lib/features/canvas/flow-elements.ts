// The canvas adapter (11-ui-architecture.md, What is rendered, Anchors and Performance rules): the
// core's render data in, Svelte Flow nodes and edges out.
// - the node type follows the level of detail (`table`, `table-keys`, and below 25% the
//   header-only `table-collapsed`, the design preview's Table names only card, D3) and a
//   collapsed table's `table-collapsed`; stubs are compact
// - the column display (CV-22) draws key columns only, or every table as its header alone, as
//   the design preview does; a line to a column not drawn meets the table where the preview's
//   line does: its first row's middle, or its header when no rows are drawn
// - every node gets width, height and handles from our geometry, so Svelte Flow culls it
//   without mounting it first (SPIKE-01)
// - a node or edge object is reused while its render data is unchanged, so Svelte Flow keeps
//   its measured internals
// - an edge end goes to its column's handle when the column is drawn, else to the table handle
// - lines on one row (or one header) meet at its middle, as in the design preview (owner,
//   2026-12-02, RL-08); a line touching a selected table is highlighted (CV-09)
// - a group's region is its own node behind the tables, hugging all its tables (from the light
//   index for tables not drawn), as the design preview draws it; groups are not parent nodes
// - notes are nodes Svelte Flow drags like tables
// - a line carries its label (RL-10.3) and its ends at every level, as the design preview draws
//   them, its label being its kind or its constraint name; below 25% (the compact level) it does
//   not take the pointer, and from 500 lines built it is drawn without them (PF-01.5)
import type {
  Detail,
  Dialect,
  Id,
  IndexEntry,
  NoteRender,
  Rect,
  RelationshipRender,
  RelationshipStyle,
  RenderData,
  TableRender,
} from "@dbtablesketch/core-protocol";
import { Position, type Edge, type Node, type NodeHandle } from "@xyflow/svelte";

import { lineLabelText, type LineLabels } from "#lib/features/canvas-ui/line-label.ts";
import { groupHeaderHeight, groupPadding } from "#lib/features/canvas-ui/table-geometry.ts";
import { messages } from "#lib/i18n/en.ts";
import type { ColumnDisplay } from "#lib/state/layout-state.svelte.ts";

import type { Box } from "./relationship-route.ts";

import {
  areLineEndsDrawn,
  columnRowHeight,
  columnRowMiddles,
  commentLineHeight,
  handleSize,
  tableHeaderHeight,
  tableHeight,
} from "./canvas-geometry.ts";

export type TableNodeType = "table" | "table-keys" | "table-compact" | "table-collapsed";
export type TableNodeData = { table: TableRender };
/**
 * A group, from the light index, and the width of its region as drawn (it hugs the group's
 * tables, GR-01).
 */
export type GroupNodeData = { group: IndexEntry; width: number };
export type NoteNodeData = { note: NoteRender };
export type RelationshipEdgeData = {
  relationship: RelationshipRender;
  /**
   * Whether the line takes the pointer: above the compact level only, so the level with the most
   * lines draws one path less for each (PF-01.4).
   */
  isPickable: boolean;
  /**
   * Whether its ends (RL-10) and label (RL-10.3) are drawn: at every level, as the design
   * preview draws them, but below 25% only while fewer than 500 lines are built (PF-01.5).
   */
  showsEnds: boolean;
  style: RelationshipStyle;
  isSelected: boolean;
  /** Selected, or touching a selected table (CV-09). */
  isHighlighted: boolean;
  /** The two tables' widths and heights as drawn, for the line's route. */
  fromWidth: number;
  toWidth: number;
  /** Each end's height on its table (row middle, or the header's) and the table's height. */
  fromRowMiddle: number;
  toRowMiddle: number;
  fromHeight: number;
  toHeight: number;
  /**
   * The tables in view, which a bent line's route keeps clear of (RL-09.2), as the design
   * preview routes it; empty for a line without a bend.
   */
  obstacles: Box[];
  /** The line's label by its middle (RL-10.3), or null when lines are not labelled. */
  label: string | null;
};

export type TableNode = Node<TableNodeData, TableNodeType>;
export type CanvasNode =
  TableNode | Node<GroupNodeData, "group-region"> | Node<NoteNodeData, "sticky-note">;
export type RelationshipEdge = Edge<RelationshipEdgeData, "relationship">;

/**
 * The node type for each level of detail (PF-01.2): every level is a form the design preview
 * draws, so the name-only level below 25% is its Table names only card, the header alone (D3).
 */
const nodeTypeForDetail: Record<Detail, TableNodeType> = {
  full: "table",
  keys: "table-keys",
  compact: "table-collapsed",
};

/**
 * The node type; Table names only (CV-22) draws every table as its header, like a collapsed one.
 * A stub, the far end of a line to a table outside the view, is not a level: it stays compact.
 */
export function tableNodeType(
  table: TableRender,
  detail: Detail,
  columnDisplay: ColumnDisplay = "all",
): TableNodeType {
  if (table.stub) {
    return "table-compact";
  }
  return table.collapsed || columnDisplay === "names"
    ? "table-collapsed"
    : nodeTypeForDetail[detail];
}

/** The key columns, primary and foreign, that Keys only draws (CV-22). */
function isKeyColumn(column: TableRender["columns"][number]): boolean {
  return column.primary_key || column.foreign_key;
}

/**
 * The tables Keys only draws at the full level, kept per render data object (and comment
 * setting) so the same table gives the same object and its node is reused (PF-01.5).
 */
const keyColumnTables = new WeakMap<
  TableRender,
  { areCommentsShown: boolean; table: TableRender }
>();

/**
 * A table as the column display draws it (CV-22): at the full level, Keys only keeps the key
 * columns and its height follows the rows drawn, as the design preview draws it; every other
 * table is drawn as the core sent it (the keys level already has only key columns).
 */
function shownTableFor(
  table: TableRender,
  detail: Detail,
  columnDisplay: ColumnDisplay,
  areCommentsShown: boolean,
): TableRender {
  if (columnDisplay !== "keys" || detail !== "full" || table.stub || table.collapsed) {
    return table;
  }
  const kept = keyColumnTables.get(table);
  if (kept && kept.areCommentsShown === areCommentsShown) {
    return kept.table;
  }
  const columns = table.columns.filter(isKeyColumn);
  const commentLine = (hasComment: boolean) =>
    areCommentsShown && hasComment ? commentLineHeight : 0;
  const height = columns.reduce(
    (total, column) => total + columnRowHeight + commentLine(column.has_comment),
    tableHeaderHeight + commentLine(table.has_comment),
  );
  const shownTable: TableRender = { ...table, columns, h: height };
  keyColumnTables.set(table, { areCommentsShown, table: shownTable });
  return shownTable;
}

function sideHandles(handleId: string, middle: number, width: number): NodeHandle[] {
  const top = middle - handleSize / 2;
  return [
    {
      id: `${handleId}-left`,
      type: "source",
      position: Position.Left,
      x: -handleSize / 2,
      y: top,
      width: handleSize,
      height: handleSize,
    },
    {
      id: `${handleId}-right`,
      type: "source",
      position: Position.Right,
      x: width - handleSize / 2,
      y: top,
      width: handleSize,
      height: handleSize,
    },
  ];
}

/**
 * The height a table node is drawn with: the core's `h` (full height, comment lines included),
 * except at the keys level, which draws the header and its key rows only, like the design
 * preview's Keys only display (owner, 2026-12-02).
 */
export function drawnTableHeight(table: TableRender, nodeType: TableNodeType): number {
  if (nodeType === "table-keys") {
    return tableHeaderHeight + table.columns.length * columnRowHeight;
  }
  if (nodeType === "table-collapsed") {
    // A collapsed table, or any table under Table names only (CV-22), is its header alone.
    return tableHeaderHeight;
  }
  return tableHeight(table);
}

/**
 * The table nodes with a 1px border round rows that fill the table's height (the full, keys and
 * collapsed nodes, as the design preview draws them) are 2px taller in the page. Svelte Flow is
 * given that height, so it never measures a node again as it mounts, which reads the layout of
 * every handle in it (PF-01.4); the compact node is drawn at exactly the table's height.
 */
function nodeBorderHeight(nodeType: TableNodeType): number {
  return nodeType === "table-compact" ? 0 : 2;
}

/** Whether a node draws comment lines: shown comments, at the full level only (CO-12.3). */
export function drawsComments(nodeType: TableNodeType, areCommentsShown: boolean): boolean {
  return areCommentsShown && nodeType === "table";
}

/** Table handles at the header, and one handle per drawn column row on each side (Anchors). */
export function tableHandles(
  table: TableRender,
  nodeType: TableNodeType,
  areCommentsShown = false,
): NodeHandle[] {
  const handles = sideHandles("table", tableHeaderHeight / 2, table.w);
  if (nodeType === "table" || nodeType === "table-keys") {
    const middles = columnRowMiddles(table, drawsComments(nodeType, areCommentsShown));
    table.columns.forEach((column, rowPosition) => {
      handles.push(...sideHandles(column.id, middles[rowPosition]!, table.w));
    });
  }
  return handles;
}

type Reused<Element> = Map<string, { data: unknown; element: Element }>;

/** What is selected: tables (CV-09) and the selected relationship line (RL-04). */
export type SelectionOptions = {
  selectedIds: ReadonlySet<string>;
  /** The selected relationship line (RL-04), or null. */
  selectedRelationshipId?: Id | null;
};

/** A group from the light index with its tables, wherever they are (GR-01). */
export type GroupSource = { group: IndexEntry; tables: readonly IndexEntry[] };

export type BuildOptions = SelectionOptions & {
  detail: Detail;
  /**
   * Every group with its tables, from the light index: a region hugs all its tables, drawn or
   * not, as the design preview draws it, so a stale stored box never matters. Groups whose region
   * misses `rect` (the subscription rectangle) are left out; a group with no tables is not drawn.
   */
  groups?: readonly GroupSource[];
  rect?: Rect | null;
  /** The diagram's line notation (RL-10). */
  relationshipStyle?: RelationshipStyle;
  /** Whether comments are drawn under headers and rows (CO-12.3); moves the row handles. */
  areCommentsShown?: boolean;
  /** Every column, key columns only, or table names only (CV-22). */
  columnDisplay?: ColumnDisplay;
  /** What lines are labelled with (RL-10.3), and the dialect that names their constraints. */
  lineLabels?: LineLabels;
  dialect?: Dialect | "";
  /**
   * Positions and widths a drag or resize gave, kept until the core answers, so a rebuild in
   * between does not jump the table back (Interaction rules).
   */
  localBoxes: ReadonlyMap<string, { x: number; y: number; width?: number }>;
  previousNodes: Reused<CanvasNode>;
  previousEdges: Reused<RelationshipEdge>;
};

/**
 * What a build worked out once for every table and line, kept so a change of selection builds
 * again only the tables it changed and the lines touching them (PF-01.5).
 */
export type BuildContext = Omit<BuildOptions, "previousNodes" | "previousEdges"> & {
  settingsKey: string;
  isPickable: boolean;
  showsEnds: boolean;
  style: RelationshipStyle;
  tableById: ReadonlyMap<Id, TableRender>;
  relationshipById: ReadonlyMap<Id, RelationshipRender>;
  /** The drawn lines of each table. */
  relationshipIdsByTable: ReadonlyMap<Id, readonly Id[]>;
  drawnColumnIds: ReadonlyMap<Id, ReadonlySet<Id>>;
  tableCenters: ReadonlyMap<Id, number>;
  tableWidths: ReadonlyMap<Id, number>;
  tableHeights: ReadonlyMap<Id, number>;
  /** Row middles of drawn columns, keyed `<table id>|<column id>`. */
  rowMiddles: ReadonlyMap<string, number>;
  /**
   * Where a line to a column not drawn meets a table drawn with rows, as the design preview
   * draws it (Keys only, CV-22): the first row's middle, under the header and its comment.
   */
  hiddenColumnRowMiddles: ReadonlyMap<Id, number>;
  tableBoxes: Box[];
};

export type BuiltElements = {
  nodes: CanvasNode[];
  edges: RelationshipEdge[];
  reusableNodes: Reused<CanvasNode>;
  reusableEdges: Reused<RelationshipEdge>;
  context: BuildContext;
};

/**
 * Reuses the previous object when it was built from the same render data with the same
 * settings; render data objects are replaced by the core on every change, so identity is enough.
 */
function reuse<Element>(
  previous: Reused<Element>,
  next: Reused<Element>,
  id: string,
  data: unknown,
  build: () => Element,
): Element {
  const reused = previous.get(id);
  const element = reused && reused.data === data ? reused.element : build();
  next.set(id, { data, element });
  return element;
}

/**
 * What a screen reader calls a table on the canvas, at every level: "Table users, 6 columns,
 * 2 relationships" (TH-04.3), the design preview's name.
 */
export function tableAccessibleLabel(table: TableRender): string {
  return messages.tableNodeLabel(table.name, table.column_count, table.relationship_count);
}

/** A table's node, the previous object while its render data, selection and settings are the same. */
function tableNodeFor(
  table: TableRender,
  context: BuildContext,
  previousNodes: Reused<CanvasNode>,
  reusableNodes: Reused<CanvasNode>,
): CanvasNode {
  const nodeType = tableNodeType(table, context.detail, context.columnDisplay);
  const isSelected = context.selectedIds.has(table.id);
  const height = context.tableHeights.get(table.id)!;
  // The selection and the settings are part of what the node is built from.
  const reuseKey = { table, isSelected, settingsKey: context.settingsKey };
  const previous = previousNodes.get(table.id);
  const previousKey = previous?.data as typeof reuseKey | undefined;
  const localBox = context.localBoxes.get(table.id);
  const isSame =
    localBox === undefined &&
    previousKey !== undefined &&
    previousKey.table === table &&
    previousKey.isSelected === isSelected &&
    previousKey.settingsKey === context.settingsKey;
  const width = localBox?.width ?? table.w;
  const nodeHeight = height + nodeBorderHeight(nodeType);
  const node: CanvasNode = isSame
    ? previous!.element
    : {
        id: table.id,
        type: nodeType,
        position: localBox ? { x: localBox.x, y: localBox.y } : { x: table.x, y: table.y },
        width,
        height: nodeHeight,
        // Our own sizes stand for Svelte Flow's measurement (it never measures these nodes),
        // so its resizer starts from the real size.
        measured: { width, height: nodeHeight },
        handles: tableHandles(table, nodeType, context.areCommentsShown),
        data: { table },
        selected: isSelected,
        // Whether tables can be dragged (the select tool, editable) is Svelte Flow's
        // `nodesDraggable`, so switching tools builds no node again (PF-01.5); a stub never is,
        // nor a locked table (TB-14.1), which a drag of several selected tables leaves too.
        ...(table.stub || table.locked ? { draggable: false } : {}),
        selectable: !table.stub,
        deletable: false,
        // A button that is pressed while selected, as the design preview's card (TH-04.3), at
        // every level; Svelte Flow's "node" role description is dropped so it reads as a button.
        // Like the preview's, it is named by its content (the card's hidden label,
        // `tableAccessibleLabel`), so the name holds the text it shows. A collapsed card shows
        // only the name and the column count, which the label holds, so it is named by the
        // node's own label and its card has no hidden one: hundreds mount in a pan (PF-01.4).
        ariaRole: "button",
        ...(nodeType === "table-collapsed" ? { ariaLabel: tableAccessibleLabel(table) } : {}),
        domAttributes: {
          "aria-pressed": isSelected,
          "aria-roledescription": undefined,
        },
      };
  // A node built from a local box is never reused: the next build takes the core's box.
  reusableNodes.set(table.id, { data: localBox ? {} : reuseKey, element: node });
  return node;
}

/**
 * A line's label (RL-10.3), named from its foreign key end's table and column, at every level:
 * at the name-only level too, as the design preview's Table names only (PF-01.2, D8), unless the
 * lines there are too many to draw with their ends (PF-01.5).
 */
function relationshipLabel(relationship: RelationshipRender, context: BuildContext): string | null {
  const lineLabels = context.lineLabels ?? "none";
  if (lineLabels === "none" || !context.showsEnds) {
    return null;
  }
  const fromTable = context.tableById.get(relationship.from.table_id);
  return lineLabelText(
    lineLabels,
    {
      kind: relationship.relationship_kind,
      constraintName: relationship.name,
      fromTableName: fromTable?.name ?? "",
      fromColumnName:
        fromTable?.columns.find((column) => column.id === relationship.from.column_id)?.name ?? "",
    },
    context.dialect ?? "",
  );
}

/** A line's edge, the previous object while what it is drawn from is the same. */
function relationshipEdgeFor(
  relationship: RelationshipRender,
  context: BuildContext,
  previousEdges: Reused<RelationshipEdge>,
  reusableEdges: Reused<RelationshipEdge>,
): RelationshipEdge {
  const anchorOf = (end: { table_id: Id; column_id: Id }) =>
    context.drawnColumnIds.get(end.table_id)?.has(end.column_id) ? end.column_id : "table";
  const rowMiddleOf = (end: { table_id: Id; column_id: Id }) =>
    context.rowMiddles.get(`${end.table_id}|${end.column_id}`) ??
    context.hiddenColumnRowMiddles.get(end.table_id) ??
    tableHeaderHeight / 2;
  const fromCenter = context.tableCenters.get(relationship.from.table_id)!;
  const toCenter = context.tableCenters.get(relationship.to.table_id)!;
  const isLeftToRight = fromCenter <= toCenter;
  const sourceHandle = `${anchorOf(relationship.from)}-${isLeftToRight ? "right" : "left"}`;
  const targetHandle = `${anchorOf(relationship.to)}-${isLeftToRight ? "left" : "right"}`;
  const isSelected = context.selectedRelationshipId === relationship.id;
  const isHighlighted =
    isSelected ||
    context.selectedIds.has(relationship.from.table_id) ||
    context.selectedIds.has(relationship.to.table_id);
  const fromWidth = context.tableWidths.get(relationship.from.table_id)!;
  const toWidth = context.tableWidths.get(relationship.to.table_id)!;
  const fromRowMiddle = rowMiddleOf(relationship.from);
  const toRowMiddle = rowMiddleOf(relationship.to);
  const fromHeight = context.tableHeights.get(relationship.from.table_id)!;
  const toHeight = context.tableHeights.get(relationship.to.table_id)!;
  // A bent line routes round the tables; the selected hand-shaped line needs them for Tidy line.
  const obstacles =
    relationship.bend || (isSelected && relationship.route) ? context.tableBoxes : [];
  const { isPickable, showsEnds, style } = context;
  const label = relationshipLabel(relationship, context);
  const edgeKey = [
    label,
    sourceHandle,
    targetHandle,
    isPickable,
    showsEnds,
    style,
    isSelected,
    isHighlighted,
    fromWidth,
    toWidth,
    fromRowMiddle,
    toRowMiddle,
    fromHeight,
    toHeight,
  ].join("|");
  const previous = previousEdges.get(relationship.id);
  const previousKey = previous?.data as
    { relationship: RelationshipRender; edgeKey: string } | undefined;
  const edge: RelationshipEdge =
    previousKey &&
    previousKey.relationship === relationship &&
    previousKey.edgeKey === edgeKey &&
    obstacles.length === 0
      ? previous!.element
      : {
          id: relationship.id,
          type: "relationship",
          source: relationship.from.table_id,
          target: relationship.to.table_id,
          sourceHandle,
          targetHandle,
          data: {
            relationship,
            isPickable,
            showsEnds,
            style,
            isSelected,
            isHighlighted,
            fromWidth,
            toWidth,
            fromRowMiddle,
            toRowMiddle,
            fromHeight,
            toHeight,
            obstacles,
            label,
          },
          selectable: false,
          focusable: false,
          // Every line stays under the tables, highlighted or not, as in the design preview.
          zIndex: 0,
        };
  reusableEdges.set(relationship.id, { data: { relationship, edgeKey }, element: edge });
  return edge;
}

/**
 * A drawn table's box as drawn now: a gesture's local box, or its render data at this level of
 * detail; undefined for a table not drawn (outside the view, or a stub), unless a gesture holds
 * it: then where the gesture has it, at its light index size (`entry`), since edge scrolling can
 * take a held table past what the core sent around its saved place (CV-01.4).
 */
export function drawnBoxOf(
  context: BuildContext,
  tableId: Id,
  entry?: IndexEntry,
): Rect | undefined {
  const table = context.tableById.get(tableId);
  const localBox = context.localBoxes.get(tableId);
  if (!table || table.stub) {
    return localBox && entry
      ? { x: localBox.x, y: localBox.y, w: localBox.width ?? entry.w, h: entry.h }
      : undefined;
  }
  return {
    x: localBox?.x ?? table.x,
    y: localBox?.y ?? table.y,
    w: localBox?.width ?? table.w,
    h: context.tableHeights.get(tableId)!,
  };
}

/**
 * A group's region as the design preview draws it (GR-01, CV-19): its tables' box plus padding
 * and the header strip, each table as drawn when it is (`drawnBox`), else its light index box;
 * null for a group with no tables, which is not drawn.
 */
export function groupRegionFor(
  groupTables: readonly IndexEntry[],
  drawnBox: (tableId: Id, entry: IndexEntry) => Rect | undefined,
): Rect | null {
  if (groupTables.length === 0) {
    return null;
  }
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const entry of groupTables) {
    const box = drawnBox(entry.id, entry) ?? entry;
    left = Math.min(left, box.x);
    top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.w);
    bottom = Math.max(bottom, box.y + box.h);
  }
  return {
    x: left - groupPadding,
    y: top - groupPadding - groupHeaderHeight,
    w: right - left + groupPadding * 2,
    h: bottom - top + groupPadding * 2 + groupHeaderHeight,
  };
}

function rectanglesMeet(first: Rect, second: Rect): boolean {
  return (
    first.x <= second.x + second.w &&
    first.x + first.w >= second.x &&
    first.y <= second.y + second.h &&
    first.y + first.h >= second.y
  );
}

/** A group's region node, the previous object while the group and its region are the same. */
function groupNodeFor(
  group: IndexEntry,
  region: Rect,
  previousNodes: Reused<CanvasNode>,
  reusableNodes: Reused<CanvasNode>,
): CanvasNode {
  const regionKey = `${region.x},${region.y},${region.w},${region.h}`;
  const previous = previousNodes.get(group.id);
  const previousKey = previous?.data as { group: IndexEntry; regionKey: string } | undefined;
  const reuseKey =
    previousKey?.group === group && previousKey.regionKey === regionKey
      ? previousKey
      : { group, regionKey };
  return reuse(previousNodes, reusableNodes, group.id, reuseKey, () => ({
    id: group.id,
    type: "group-region",
    position: { x: region.x, y: region.y },
    width: region.w,
    height: region.h,
    measured: { width: region.w, height: region.h },
    handles: [],
    data: { group, width: region.w },
    draggable: false,
    selectable: false,
    // The group header button inside is the Tab stop (TH-04.1); the wrapper has no name or ring.
    focusable: false,
    zIndex: -1,
  }));
}

export function buildFlowElements(
  render: Iterable<RenderData>,
  options: BuildOptions,
): BuiltElements {
  const tables: TableRender[] = [];
  const notes: NoteRender[] = [];
  const relationships: RelationshipRender[] = [];
  const areCommentsShown = options.areCommentsShown ?? false;
  const columnDisplay = options.columnDisplay ?? "all";
  for (const data of render) {
    if (data.kind === "group") {
      // Groups come from the light index (`options.groups`).
      continue;
    } else if (data.kind === "table") {
      tables.push(shownTableFor(data, options.detail, columnDisplay, areCommentsShown));
    } else if (data.kind === "note") {
      notes.push(data);
    } else {
      relationships.push(data);
    }
  }

  const nodes: CanvasNode[] = [];
  const reusableNodes: Reused<CanvasNode> = new Map();
  const settingsKey = `${options.detail}|${areCommentsShown}|${columnDisplay}`;

  const tableById = new Map<Id, TableRender>();
  const drawnColumnIds = new Map<string, ReadonlySet<string>>();
  const tableCenters = new Map<string, number>();
  const tableWidths = new Map<string, number>();
  const tableHeights = new Map<string, number>();
  const rowMiddles = new Map<string, number>();
  const hiddenColumnRowMiddles = new Map<Id, number>();
  for (const table of tables) {
    const nodeType = tableNodeType(table, options.detail, columnDisplay);
    tableById.set(table.id, table);
    tableCenters.set(table.id, table.x + table.w / 2);
    tableWidths.set(table.id, options.localBoxes.get(table.id)?.width ?? table.w);
    tableHeights.set(table.id, drawnTableHeight(table, nodeType));
    if (nodeType === "table" || nodeType === "table-keys") {
      const areCommentsDrawn = drawsComments(nodeType, areCommentsShown);
      const middles = columnRowMiddles(table, areCommentsDrawn);
      table.columns.forEach((column, rowPosition) => {
        rowMiddles.set(`${table.id}|${column.id}`, middles[rowPosition]!);
      });
      const headerBlockHeight =
        tableHeaderHeight + (areCommentsDrawn && table.comment ? commentLineHeight : 0);
      hiddenColumnRowMiddles.set(table.id, headerBlockHeight + columnRowHeight / 2);
    }
    drawnColumnIds.set(
      table.id,
      new Set(
        nodeType === "table" || nodeType === "table-keys"
          ? table.columns.map((column) => column.id)
          : [],
      ),
    );
  }
  const tableBoxes: Box[] = tables
    .filter((table) => !table.stub)
    .map((table) => {
      const localBox = options.localBoxes.get(table.id);
      const left = localBox?.x ?? table.x;
      const top = localBox?.y ?? table.y;
      return {
        left,
        right: left + (localBox?.width ?? table.w),
        top,
        bottom: top + tableHeights.get(table.id)!,
      };
    });
  const drawnRelationships = relationships.filter(
    (relationship) =>
      tableCenters.has(relationship.from.table_id) && tableCenters.has(relationship.to.table_id),
  );
  const relationshipById = new Map<Id, RelationshipRender>();
  const relationshipIdsByTable = new Map<Id, Id[]>();
  for (const relationship of drawnRelationships) {
    relationshipById.set(relationship.id, relationship);
    for (const tableId of new Set([relationship.from.table_id, relationship.to.table_id])) {
      const tableRelationshipIds = relationshipIdsByTable.get(tableId);
      if (tableRelationshipIds) {
        tableRelationshipIds.push(relationship.id);
      } else {
        relationshipIdsByTable.set(tableId, [relationship.id]);
      }
    }
  }
  const { previousNodes, previousEdges, ...buildSettings } = options;
  const context: BuildContext = {
    ...buildSettings,
    areCommentsShown,
    columnDisplay,
    settingsKey,
    isPickable: options.detail !== "compact",
    showsEnds: areLineEndsDrawn(options.detail, drawnRelationships.length),
    style: options.relationshipStyle ?? "labels",
    tableById,
    relationshipById,
    relationshipIdsByTable,
    drawnColumnIds,
    tableCenters,
    tableWidths,
    tableHeights,
    rowMiddles,
    hiddenColumnRowMiddles,
    tableBoxes,
  };

  for (const groupSource of options.groups ?? []) {
    const region = groupRegionFor(groupSource.tables, (tableId, entry) =>
      drawnBoxOf(context, tableId, entry),
    );
    if (!region || (options.rect && !rectanglesMeet(region, options.rect))) {
      continue;
    }
    nodes.push(groupNodeFor(groupSource.group, region, previousNodes, reusableNodes));
  }

  for (const table of tables) {
    nodes.push(tableNodeFor(table, context, previousNodes, reusableNodes));
  }

  for (const note of notes) {
    nodes.push(
      reuse(previousNodes, reusableNodes, note.id, note, () => ({
        id: note.id,
        type: "sticky-note",
        position: { x: note.x, y: note.y },
        width: note.w,
        height: note.h,
        measured: { width: note.w, height: note.h },
        handles: [],
        data: { note },
        // Dragged by Svelte Flow like a table (its `nodesDraggable`); selected by its own press.
        selectable: false,
        // The note button inside is the Tab stop (TH-04.1); the wrapper has no name or ring.
        focusable: false,
      })),
    );
  }

  const edges: RelationshipEdge[] = [];
  const reusableEdges: Reused<RelationshipEdge> = new Map();
  for (const relationship of drawnRelationships) {
    edges.push(relationshipEdgeFor(relationship, context, previousEdges, reusableEdges));
  }
  return { nodes, edges, reusableNodes, reusableEdges, context };
}

export type SelectionUpdate = {
  /** The new nodes of the tables whose selection changed (the others stay as they are). */
  nodes: CanvasNode[];
  /** The lines touching those tables, and the line selected before or now, that changed. */
  edges: RelationshipEdge[];
  context: BuildContext;
};

/**
 * The elements a change of selection alone changes (PF-01.5): the tables whose selection
 * changed and the lines touching them or selected before or now are built again, through the
 * same rules as `buildFlowElements`. The work follows what changed, not the diagram, so a lasso
 * over 2,000 tables stays within the long-task budget. The reusable maps are updated in place.
 */
export function updateSelection(
  built: Pick<BuiltElements, "reusableNodes" | "reusableEdges" | "context">,
  selection: SelectionOptions,
): SelectionUpdate {
  const previous = built.context;
  const context: BuildContext = {
    ...previous,
    selectedIds: selection.selectedIds,
    selectedRelationshipId: selection.selectedRelationshipId ?? null,
  };
  const changedTableIds = new Set<Id>();
  for (const tableId of previous.selectedIds) {
    if (!context.selectedIds.has(tableId)) {
      changedTableIds.add(tableId);
    }
  }
  for (const tableId of context.selectedIds) {
    if (!previous.selectedIds.has(tableId)) {
      changedTableIds.add(tableId);
    }
  }
  const relationshipIds = new Set<Id>();
  for (const relationshipId of [previous.selectedRelationshipId, context.selectedRelationshipId]) {
    if (relationshipId) {
      relationshipIds.add(relationshipId);
    }
  }
  const nodes: CanvasNode[] = [];
  for (const tableId of changedTableIds) {
    const table = previous.tableById.get(tableId);
    if (!table) {
      continue;
    }
    const before = built.reusableNodes.get(tableId)?.element;
    const node = tableNodeFor(table, context, built.reusableNodes, built.reusableNodes);
    if (node !== before) {
      nodes.push(node);
    }
    for (const relationshipId of previous.relationshipIdsByTable.get(tableId) ?? []) {
      relationshipIds.add(relationshipId);
    }
  }
  const edges: RelationshipEdge[] = [];
  for (const relationshipId of relationshipIds) {
    const relationship = previous.relationshipById.get(relationshipId);
    if (!relationship) {
      continue;
    }
    const before = built.reusableEdges.get(relationshipId)?.element;
    const edge = relationshipEdgeFor(
      relationship,
      context,
      built.reusableEdges,
      built.reusableEdges,
    );
    if (edge !== before) {
      edges.push(edge);
    }
  }
  return { nodes, edges, context };
}
