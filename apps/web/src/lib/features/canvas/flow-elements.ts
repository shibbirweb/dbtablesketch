// The canvas adapter (11-ui-architecture.md, What is rendered, Anchors and Performance rules): the
// core's render data in, Svelte Flow nodes and edges out.
// - the node type follows the level of detail (`table`, `table-keys`, `table-compact`) and a
//   collapsed table's header-only `table-collapsed`; stubs are compact
// - every node gets width, height and handles from our geometry, so Svelte Flow culls it
//   without mounting it first (SPIKE-01)
// - a node or edge object is reused while its render data is unchanged, so Svelte Flow keeps
//   its measured internals
// - an edge end goes to its column's handle when the column is drawn, else to the table handle
// - lines on one row (or one header) meet at its middle, as in the design preview (owner,
//   2026-12-02, RL-08); a line touching a selected table is highlighted (CV-09)
// Groups and notes are drawn behind and beside tables, not as parents, until their own slice
// makes groups parent nodes (`table-group`).
import type {
  Detail,
  GroupRender,
  Id,
  NoteRender,
  RelationshipRender,
  RelationshipStyle,
  RenderData,
  TableRender,
} from "@dbtablesketch/core-protocol";
import { Position, type Edge, type Node, type NodeHandle } from "@xyflow/svelte";

import { groupHeaderHeight, groupPadding } from "#lib/features/canvas-ui/table-geometry.ts";
import { messages } from "#lib/i18n/en.ts";

import type { Box } from "./relationship-route.ts";

import {
  columnRowHeight,
  columnRowMiddles,
  handleSize,
  tableHeaderHeight,
  tableHeight,
} from "./canvas-geometry.ts";

export type TableNodeType = "table" | "table-keys" | "table-compact" | "table-collapsed";
export type TableNodeData = { table: TableRender };
export type GroupNodeData = { group: GroupRender };
export type NoteNodeData = { note: NoteRender };
export type RelationshipEdgeData = {
  relationship: RelationshipRender;
  /** Labels or markers at the ends, above the compact level (RL-10). */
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
};

export type TableNode = Node<TableNodeData, TableNodeType>;
export type CanvasNode =
  TableNode | Node<GroupNodeData, "group-region"> | Node<NoteNodeData, "sticky-note">;
export type RelationshipEdge = Edge<RelationshipEdgeData, "relationship">;

const nodeTypeForDetail: Record<Detail, TableNodeType> = {
  full: "table",
  keys: "table-keys",
  compact: "table-compact",
};

export function tableNodeType(table: TableRender, detail: Detail): TableNodeType {
  if (table.stub || detail === "compact") {
    return "table-compact";
  }
  return table.collapsed ? "table-collapsed" : nodeTypeForDetail[detail];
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

export type BuildOptions = {
  detail: Detail;
  selectedIds: ReadonlySet<string>;
  /**
   * The tables the lasso touches while it is drawn (SE-01.2): drawn as selected, but their lines
   * stay as they are until the lasso is released, as in the design preview.
   */
  lassoTableIds?: ReadonlySet<string>;
  /** The selected relationship line (RL-04), or null. */
  selectedRelationshipId?: Id | null;
  /** The diagram's line notation (RL-10). */
  relationshipStyle?: RelationshipStyle;
  /** Whether tables can be dragged (not with the pan tool, not while read-only). */
  areTablesDraggable: boolean;
  /** Whether comments are drawn under headers and rows (CO-12.3); moves the row handles. */
  areCommentsShown?: boolean;
  /**
   * Positions and widths a drag or resize gave, kept until the core answers, so a rebuild in
   * between does not jump the table back (Interaction rules).
   */
  localBoxes: ReadonlyMap<string, { x: number; y: number; width?: number }>;
  previousNodes: Reused<CanvasNode>;
  previousEdges: Reused<RelationshipEdge>;
};

export type BuiltElements = {
  nodes: CanvasNode[];
  edges: RelationshipEdge[];
  reusableNodes: Reused<CanvasNode>;
  reusableEdges: Reused<RelationshipEdge>;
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

export function buildFlowElements(
  render: Iterable<RenderData>,
  options: BuildOptions,
): BuiltElements {
  const groups: GroupRender[] = [];
  const tables: TableRender[] = [];
  const notes: NoteRender[] = [];
  const relationships: RelationshipRender[] = [];
  for (const data of render) {
    if (data.kind === "group") {
      groups.push(data);
    } else if (data.kind === "table") {
      tables.push(data);
    } else if (data.kind === "note") {
      notes.push(data);
    } else {
      relationships.push(data);
    }
  }

  const nodes: CanvasNode[] = [];
  const reusableNodes: Reused<CanvasNode> = new Map();
  const areCommentsShown = options.areCommentsShown ?? false;
  const settingsKey = `${options.detail}|${options.areTablesDraggable}|${areCommentsShown}`;

  // A group's region hugs its tables as they are drawn at this level of detail, as the design
  // preview draws it (GR-01, CV-19): their bounds plus padding and the header strip. A group
  // whose tables are all outside the view keeps its stored box.
  const memberBounds = new Map<
    string,
    { left: number; top: number; right: number; bottom: number }
  >();
  for (const table of tables) {
    if (!table.group_id || table.stub) {
      continue;
    }
    const bottom = table.y + drawnTableHeight(table, tableNodeType(table, options.detail));
    const bounds = memberBounds.get(table.group_id);
    memberBounds.set(table.group_id, {
      left: Math.min(bounds?.left ?? Infinity, table.x),
      top: Math.min(bounds?.top ?? Infinity, table.y),
      right: Math.max(bounds?.right ?? -Infinity, table.x + table.w),
      bottom: Math.max(bounds?.bottom ?? -Infinity, bottom),
    });
  }
  for (const group of groups) {
    const bounds = memberBounds.get(group.id);
    const region = bounds
      ? {
          x: bounds.left - groupPadding,
          y: bounds.top - groupPadding - groupHeaderHeight,
          w: bounds.right - bounds.left + groupPadding * 2,
          h: bounds.bottom - bounds.top + groupPadding * 2 + groupHeaderHeight,
        }
      : { x: group.x, y: group.y, w: group.w, h: group.h };
    const regionKey = `${region.x},${region.y},${region.w},${region.h}`;
    const previous = options.previousNodes.get(group.id);
    const previousKey = previous?.data as { group: GroupRender; regionKey: string } | undefined;
    const reuseKey =
      previousKey?.group === group && previousKey.regionKey === regionKey
        ? previousKey
        : { group, regionKey };
    nodes.push(
      reuse(options.previousNodes, reusableNodes, group.id, reuseKey, () => ({
        id: group.id,
        type: "group-region",
        position: { x: region.x, y: region.y },
        width: region.w,
        height: region.h,
        measured: { width: region.w, height: region.h },
        handles: [],
        data: { group },
        draggable: false,
        selectable: false,
        zIndex: -1,
      })),
    );
  }

  const drawnColumnIds = new Map<string, ReadonlySet<string>>();
  const tableCenters = new Map<string, number>();
  const tableWidths = new Map<string, number>();
  const tableHeights = new Map<string, number>();
  /** Row middles of drawn columns, keyed `<table id>|<column id>`. */
  const rowMiddles = new Map<string, number>();
  for (const table of tables) {
    const nodeType = tableNodeType(table, options.detail);
    const isSelected =
      options.selectedIds.has(table.id) || (options.lassoTableIds?.has(table.id) ?? false);
    const height = drawnTableHeight(table, nodeType);
    tableCenters.set(table.id, table.x + table.w / 2);
    tableWidths.set(table.id, options.localBoxes.get(table.id)?.width ?? table.w);
    tableHeights.set(table.id, height);
    if (nodeType === "table" || nodeType === "table-keys") {
      const middles = columnRowMiddles(table, drawsComments(nodeType, areCommentsShown));
      table.columns.forEach((column, rowPosition) => {
        rowMiddles.set(`${table.id}|${column.id}`, middles[rowPosition]!);
      });
    }
    drawnColumnIds.set(
      table.id,
      new Set(
        nodeType === "table" || nodeType === "table-keys"
          ? table.columns.map((column) => column.id)
          : [],
      ),
    );
    // The selection and the settings are part of what the node is built from.
    const reuseKey = { table, isSelected, settingsKey };
    const previous = options.previousNodes.get(table.id);
    const previousKey = previous?.data as typeof reuseKey | undefined;
    const localBox = options.localBoxes.get(table.id);
    const isSame =
      localBox === undefined &&
      previousKey !== undefined &&
      previousKey.table === table &&
      previousKey.isSelected === isSelected &&
      previousKey.settingsKey === settingsKey;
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
          handles: tableHandles(table, nodeType, areCommentsShown),
          data: { table },
          selected: isSelected,
          draggable: options.areTablesDraggable && !table.stub,
          selectable: !table.stub,
          deletable: false,
          ariaLabel: messages.tableNodeLabel(
            table.name,
            table.column_count,
            table.relationship_count,
          ),
        };
    nodes.push(node);
    // A node built from a local box is never reused: the next build takes the core's box.
    reusableNodes.set(table.id, { data: localBox ? {} : reuseKey, element: node });
  }

  for (const note of notes) {
    nodes.push(
      reuse(options.previousNodes, reusableNodes, note.id, note, () => ({
        id: note.id,
        type: "sticky-note",
        position: { x: note.x, y: note.y },
        width: note.w,
        height: note.h,
        measured: { width: note.w, height: note.h },
        handles: [],
        data: { note },
        draggable: false,
        selectable: false,
      })),
    );
  }

  const edges: RelationshipEdge[] = [];
  const reusableEdges: Reused<RelationshipEdge> = new Map();
  const showsEnds = options.detail !== "compact";
  const style = options.relationshipStyle ?? "labels";
  const drawnRelationships = relationships.filter(
    (relationship) =>
      tableCenters.has(relationship.from.table_id) && tableCenters.has(relationship.to.table_id),
  );
  const anchorOf = (end: { table_id: Id; column_id: Id }) =>
    drawnColumnIds.get(end.table_id)?.has(end.column_id) ? end.column_id : "table";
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
  const rowMiddleOf = (end: { table_id: Id; column_id: Id }) =>
    rowMiddles.get(`${end.table_id}|${end.column_id}`) ?? tableHeaderHeight / 2;
  for (const relationship of drawnRelationships) {
    const fromCenter = tableCenters.get(relationship.from.table_id)!;
    const toCenter = tableCenters.get(relationship.to.table_id)!;
    const isLeftToRight = fromCenter <= toCenter;
    const sourceHandle = `${anchorOf(relationship.from)}-${isLeftToRight ? "right" : "left"}`;
    const targetHandle = `${anchorOf(relationship.to)}-${isLeftToRight ? "left" : "right"}`;
    const isSelected = options.selectedRelationshipId === relationship.id;
    const isHighlighted =
      isSelected ||
      options.selectedIds.has(relationship.from.table_id) ||
      options.selectedIds.has(relationship.to.table_id);
    const fromWidth = tableWidths.get(relationship.from.table_id)!;
    const toWidth = tableWidths.get(relationship.to.table_id)!;
    const fromRowMiddle = rowMiddleOf(relationship.from);
    const toRowMiddle = rowMiddleOf(relationship.to);
    const fromHeight = tableHeights.get(relationship.from.table_id)!;
    const toHeight = tableHeights.get(relationship.to.table_id)!;
    const obstacles = relationship.bend ? tableBoxes : [];
    const edgeKey = [
      sourceHandle,
      targetHandle,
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
    const previous = options.previousEdges.get(relationship.id);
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
            },
            selectable: false,
            focusable: false,
            // Every line stays under the tables, highlighted or not, as in the design preview.
            zIndex: 0,
          };
    edges.push(edge);
    reusableEdges.set(relationship.id, { data: { relationship, edgeKey }, element: edge });
  }
  return { nodes, edges, reusableNodes, reusableEdges };
}
