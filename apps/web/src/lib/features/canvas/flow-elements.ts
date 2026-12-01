// The canvas adapter (11-ui-architecture.md, What is rendered, Anchors and Performance rules): the
// core's render data in, Svelte Flow nodes and edges out.
// - the node type follows the level of detail (`table`, `table-keys`, `table-compact`) and a
//   collapsed table's header-only `table-collapsed`; stubs are compact
// - every node gets width, height and handles from our geometry, so Svelte Flow culls it
//   without mounting it first (SPIKE-01)
// - a node or edge object is reused while its render data is unchanged, so Svelte Flow keeps
//   its measured internals
// - an edge end goes to its column's handle when the column is drawn, else to the table handle
// - several lines on one row (or one header) attach at separate heights, so each stays
//   clickable (RL-08); a line touching a selected table is highlighted (CV-09)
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

import { messages } from "#lib/i18n/en.ts";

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
  /** The two tables' widths, to find their other side from the handle Svelte Flow placed. */
  fromWidth: number;
  toWidth: number;
  /** Each end's height on its table (row middle, or the header's) and the table's height. */
  fromRowMiddle: number;
  toRowMiddle: number;
  fromHeight: number;
  toHeight: number;
  /** How far each end sits above or below its row's middle, when a row has several (RL-08). */
  fromOffset: number;
  toOffset: number;
  /** How far the line's turn sits from the middle, when two tables have several lines (RL-08). */
  middleOffset: number;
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

  for (const group of groups) {
    nodes.push(
      reuse(options.previousNodes, reusableNodes, group.id, group, () => ({
        id: group.id,
        type: "group-region",
        position: { x: group.x, y: group.y },
        width: group.w,
        height: group.h,
        measured: { width: group.w, height: group.h },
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
    const isSelected = options.selectedIds.has(table.id);
    tableCenters.set(table.id, table.x + table.w / 2);
    tableWidths.set(table.id, options.localBoxes.get(table.id)?.width ?? table.w);
    tableHeights.set(table.id, tableHeight(table));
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
    const height = tableHeight(table);
    const node: CanvasNode = isSame
      ? previous!.element
      : {
          id: table.id,
          type: nodeType,
          position: localBox ? { x: localBox.x, y: localBox.y } : { x: table.x, y: table.y },
          width,
          height,
          // Our own sizes stand for Svelte Flow's measurement (it never measures these nodes),
          // so its resizer starts from the real size.
          measured: { width, height },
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
  const endOffsets = fannedOutEnds(drawnRelationships, anchorOf);
  const middleOffsets = spreadMiddles(drawnRelationships);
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
    const fromOffset = endOffsets.get(`${relationship.id}|from`) ?? 0;
    const toOffset = endOffsets.get(`${relationship.id}|to`) ?? 0;
    const middleOffset = middleOffsets.get(relationship.id) ?? 0;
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
      fromOffset,
      toOffset,
      middleOffset,
    ].join("|");
    const previous = options.previousEdges.get(relationship.id);
    const previousKey = previous?.data as
      { relationship: RelationshipRender; edgeKey: string } | undefined;
    const edge: RelationshipEdge =
      previousKey && previousKey.relationship === relationship && previousKey.edgeKey === edgeKey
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
              fromOffset,
              toOffset,
              middleOffset,
            },
            selectable: false,
            focusable: false,
            zIndex: isHighlighted ? 1 : 0,
          };
    edges.push(edge);
    reusableEdges.set(relationship.id, { data: { relationship, edgeKey }, element: edge });
  }
  return { nodes, edges, reusableNodes, reusableEdges };
}

/** The gap between the ends of lines that share a row, at most what fits in the row. */
const fanOutStep = 6;

/**
 * Spreads the ends that attach to the same row (or the same header) over its height, so each
 * line can be clicked on its own (RL-08). Keyed `<relationship id>|from` and `|to`.
 */
export function fannedOutEnds(
  relationships: RelationshipRender[],
  anchorOf: (end: { table_id: Id; column_id: Id }) => string,
): Map<string, number> {
  const endsByAnchor = new Map<string, string[]>();
  for (const relationship of relationships) {
    for (const side of ["from", "to"] as const) {
      const end = relationship[side];
      const anchor = `${end.table_id}|${anchorOf(end)}`;
      const ends = endsByAnchor.get(anchor) ?? [];
      ends.push(`${relationship.id}|${side}`);
      endsByAnchor.set(anchor, ends);
    }
  }
  const offsets = new Map<string, number>();
  for (const ends of endsByAnchor.values()) {
    if (ends.length < 2) {
      continue;
    }
    const step = Math.min(fanOutStep, (columnRowHeight - 6) / (ends.length - 1));
    ends.forEach((endKey, position) => {
      offsets.set(endKey, (position - (ends.length - 1) / 2) * step);
    });
  }
  return offsets;
}

/** The gap between the turns of lines joining the same two tables, wider than a line's hit area. */
const middleStep = 16;

/**
 * Moves apart the turns of lines that join the same two tables (or the same table to itself), so
 * their middle runs do not lie on top of each other and each can be clicked (RL-08).
 */
export function spreadMiddles(relationships: RelationshipRender[]): Map<Id, number> {
  const linesByTables = new Map<string, Id[]>();
  for (const relationship of relationships) {
    const tablePair = [relationship.from.table_id, relationship.to.table_id].sort().join("|");
    const lines = linesByTables.get(tablePair) ?? [];
    lines.push(relationship.id);
    linesByTables.set(tablePair, lines);
  }
  const offsets = new Map<Id, number>();
  for (const lines of linesByTables.values()) {
    if (lines.length < 2) {
      continue;
    }
    lines.forEach((relationshipId, position) => {
      offsets.set(relationshipId, (position - (lines.length - 1) / 2) * middleStep);
    });
  }
  return offsets;
}
