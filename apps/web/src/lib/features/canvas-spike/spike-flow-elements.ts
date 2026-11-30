// SPIKE-01 (#305): turns the core's render data into Svelte Flow nodes and edges, the job of the
// real canvas adapter (11-ui-architecture.md, What is rendered and Anchors):
// - node type per level of detail (`table`, `table-keys`, `table-compact`, `table-collapsed`);
// - groups as parent nodes, before their members, members at positions relative to the group;
// - stubs as compact nodes at their absolute position (their group is not in the render data);
// - every edge end on its column's handle when the column is drawn, otherwise the table handle;
// - optionally each node's handles computed here, so Svelte Flow can cull it before mounting it.
import type {
  Detail,
  GroupRender,
  RelationshipRender,
  RenderData,
  TableRender,
} from "@dbtablesketch/core-protocol";
import { Position, type Edge, type Node, type NodeHandle } from "@xyflow/svelte";

/** The canvas's own sizes, the same as the design preview (features/canvas/table-geometry.ts). */
export const canvasHeaderHeight = 34;
export const canvasRowHeight = 26;
export const groupHeaderHeight = 30;
const handleSize = 8;

export type TableNodeData = { table: TableRender };
export type GroupNodeData = { group: GroupRender };
export type RelationshipEdgeData = { showsLabels: boolean };

export type TableNodeType = "table" | "table-keys" | "table-compact" | "table-collapsed";
export type SpikeNode = Node<TableNodeData, TableNodeType> | Node<GroupNodeData, "table-group">;
export type SpikeEdge = Edge<RelationshipEdgeData, "relationship">;

export const levelOfDetailNodeType: Record<Detail, TableNodeType> = {
  full: "table",
  keys: "table-keys",
  compact: "table-compact",
};

export function tableNodeType(table: TableRender, detail: Detail): TableNodeType {
  if (table.stub || detail === "compact") {
    return "table-compact";
  }
  return table.collapsed ? "table-collapsed" : levelOfDetailNodeType[detail];
}

/** The drawn height: the header only when collapsed, otherwise header plus every column's row. */
export function tableNodeHeight(table: TableRender, nodeType: TableNodeType): number {
  if (nodeType === "table-collapsed") {
    return canvasHeaderHeight;
  }
  return canvasHeaderHeight + table.column_count * canvasRowHeight;
}

function sideHandles(id: string, middle: number, width: number): NodeHandle[] {
  return [
    { id: `${id}-left`, type: "source", position: Position.Left, x: -handleSize / 2, y: middle - handleSize / 2, width: handleSize, height: handleSize },
    { id: `${id}-right`, type: "source", position: Position.Right, x: width - handleSize / 2, y: middle - handleSize / 2, width: handleSize, height: handleSize },
  ];
}

/** Handles where the node component draws them: table handles at the header, one per drawn row. */
export function tableHandles(table: TableRender, nodeType: TableNodeType): NodeHandle[] {
  const handles = sideHandles("table", canvasHeaderHeight / 2, table.w);
  if (nodeType === "table" || nodeType === "table-keys") {
    table.columns.forEach((column, index) => {
      handles.push(...sideHandles(column.id, canvasHeaderHeight + index * canvasRowHeight + canvasRowHeight / 2, table.w));
    });
  }
  return handles;
}

/** The key that changes whenever the node must be rebuilt; equal keys keep the old node object. */
function tableNodeKey(table: TableRender, nodeType: TableNodeType, parentId: string | undefined): string {
  return `${nodeType}|${table.x}|${table.y}|${table.w}|${table.column_count}|${table.columns.length}|${parentId ?? ""}|${table.stub ? 1 : 0}`;
}

export type BuildOptions = {
  detail: Detail;
  hasPrecomputedHandles: boolean;
  /** Groups become parent nodes of their members (false: groups drawn as plain nodes behind). */
  hasParentGroups: boolean;
  previousNodes: Map<string, { key: string; node: SpikeNode }>;
  previousEdges: Map<string, { key: string; edge: SpikeEdge }>;
  /** Selected ids, so a rebuilt node keeps its selection. */
  selectedIds: ReadonlySet<string>;
};

export type BuiltElements = {
  nodes: SpikeNode[];
  edges: SpikeEdge[];
  nodeKeys: Map<string, { key: string; node: SpikeNode }>;
  edgeKeys: Map<string, { key: string; edge: SpikeEdge }>;
  stubCount: number;
  tableHandleEndCount: number;
};

export function buildFlowElements(render: RenderData[], options: BuildOptions): BuiltElements {
  const groups: GroupRender[] = [];
  const tables: TableRender[] = [];
  const relationships: RelationshipRender[] = [];
  for (const object of render) {
    if (object.kind === "group") {
      groups.push(object);
    } else if (object.kind === "table") {
      tables.push(object);
    } else if (object.kind === "relationship") {
      relationships.push(object);
    }
  }

  const nodes: SpikeNode[] = [];
  const nodeKeys = new Map<string, { key: string; node: SpikeNode }>();
  const groupPositions = new Map<string, { x: number; y: number }>();
  // Parents before children (Svelte Flow needs them first in the array).
  for (const group of groups) {
    groupPositions.set(group.id, { x: group.x, y: group.y });
    const key = `group|${group.x}|${group.y}|${group.w}|${group.h}`;
    const previous = options.previousNodes.get(group.id);
    const node: SpikeNode =
      previous && previous.key === key
        ? previous.node
        : {
            id: group.id,
            type: "table-group",
            position: { x: group.x, y: group.y },
            width: group.w,
            height: group.h,
            data: { group },
            selected: options.selectedIds.has(group.id),
            zIndex: -1,
            ...(options.hasPrecomputedHandles ? { handles: [] } : {}),
          };
    nodes.push(node);
    nodeKeys.set(group.id, { key, node });
  }

  // Which tables are drawn with which columns, for the anchors.
  const drawnColumns = new Map<string, Set<string>>();
  const tableCenters = new Map<string, number>();
  let stubCount = 0;
  for (const table of tables) {
    const nodeType = tableNodeType(table, options.detail);
    if (table.stub) {
      stubCount++;
    }
    tableCenters.set(table.id, table.x + table.w / 2);
    drawnColumns.set(
      table.id,
      new Set(nodeType === "table" || nodeType === "table-keys" ? table.columns.map((column) => column.id) : []),
    );
    // Stubs never get a parent: their group is outside the rectangle.
    const groupId = !table.stub && options.hasParentGroups ? groupIdOf(table, groupPositions) : undefined;
    const parentPosition = groupId ? groupPositions.get(groupId) : undefined;
    const key = tableNodeKey(table, nodeType, groupId);
    const previous = options.previousNodes.get(table.id);
    let node: SpikeNode;
    if (previous && previous.key === key) {
      node = previous.node;
    } else {
      const height = tableNodeHeight(table, nodeType);
      node = {
        id: table.id,
        type: nodeType,
        position: parentPosition
          ? { x: table.x - parentPosition.x, y: table.y - parentPosition.y }
          : { x: table.x, y: table.y },
        ...(groupId ? { parentId: groupId } : {}),
        data: { table },
        selected: options.selectedIds.has(table.id),
        ...(options.hasPrecomputedHandles
          ? { width: table.w, height, handles: tableHandles(table, nodeType) }
          : {}),
      };
    }
    nodes.push(node);
    nodeKeys.set(table.id, { key, node });
  }

  const edges: SpikeEdge[] = [];
  const edgeKeys = new Map<string, { key: string; edge: SpikeEdge }>();
  let tableHandleEndCount = 0;
  for (const relationship of relationships) {
    const fromCenter = tableCenters.get(relationship.from.table_id);
    const toCenter = tableCenters.get(relationship.to.table_id);
    if (fromCenter === undefined || toCenter === undefined) {
      continue;
    }
    const fromSide = fromCenter <= toCenter ? "right" : "left";
    const toSide = fromCenter <= toCenter ? "left" : "right";
    const fromAnchor = drawnColumns.get(relationship.from.table_id)?.has(relationship.from.column_id)
      ? relationship.from.column_id
      : "table";
    const toAnchor = drawnColumns.get(relationship.to.table_id)?.has(relationship.to.column_id)
      ? relationship.to.column_id
      : "table";
    tableHandleEndCount += (fromAnchor === "table" ? 1 : 0) + (toAnchor === "table" ? 1 : 0);
    const sourceHandle = `${fromAnchor}-${fromSide}`;
    const targetHandle = `${toAnchor}-${toSide}`;
    const showsLabels = options.detail !== "compact";
    const key = `${sourceHandle}|${targetHandle}|${showsLabels}`;
    const previous = options.previousEdges.get(relationship.id);
    const edge: SpikeEdge =
      previous && previous.key === key
        ? previous.edge
        : {
            id: relationship.id,
            type: "relationship",
            source: relationship.from.table_id,
            target: relationship.to.table_id,
            sourceHandle,
            targetHandle,
            data: { showsLabels },
            selectable: false,
          };
    edges.push(edge);
    edgeKeys.set(relationship.id, { key, edge });
  }
  return { nodes, edges, nodeKeys, edgeKeys, stubCount, tableHandleEndCount };
}

/** Render data does not carry `group_id`; the spike reads it from the light index. */
let tableGroups = new Map<string, string | null>();
export function setTableGroups(groupsByTable: Map<string, string | null>): void {
  tableGroups = groupsByTable;
}
function groupIdOf(table: TableRender, groupPositions: Map<string, unknown>): string | undefined {
  const groupId = tableGroups.get(table.id);
  return groupId && groupPositions.has(groupId) ? groupId : undefined;
}
