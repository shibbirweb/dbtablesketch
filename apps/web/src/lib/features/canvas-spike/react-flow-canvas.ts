// SPIKE-01 (#305): the React Flow comparison (D5 asks for it), throwaway. The same diagram and
// render data as the Svelte Flow page's plain setup (every table, full detail,
// `onlyRenderVisibleElements`), the same table look, and the same `window.spike` API, so the same
// Playwright gestures run on it. Written with `createElement`, so the app needs no JSX plugin.
// Its lasso gesture uses React Flow's own selection box (Shift-drag), not ours.
import type { RenderData } from "@dbtablesketch/core-protocol";
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  ConnectionMode,
  Handle,
  Position,
  ReactFlow,
  getSmoothStepPath,
  type EdgeProps,
  type NodeChangeset,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react";
import { FingerprintIcon, KeyRoundIcon, LinkIcon, MessageSquareIcon } from "lucide-react";
import { createElement as element, useCallback, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import { startCoreWorker } from "#lib/core";

import { FrameRecorder } from "./frame-recorder.ts";
import { generateSpikeDiagram, type SpikeDiagramSummary } from "./generate-spike-diagram.ts";
import {
  buildFlowElements,
  canvasHeaderHeight,
  canvasRowHeight,
  groupHeaderHeight,
  setTableGroups,
  type GroupNodeData,
  type RelationshipEdgeData,
  type SpikeEdge,
  type SpikeNode,
  type TableNodeData,
} from "./spike-flow-elements.ts";
import { tableColorToken } from "./table-color.ts";

function TableNode({ data, selected }: NodeProps): ReactNode {
  const table = (data as TableNodeData).table;
  const rows = table.columns.map((column, index) =>
    element(
      "div",
      {
        key: column.id,
        className: `relative flex items-center gap-2 px-3 ${index % 2 === 1 ? "bg-row-alternate" : ""}`,
        style: { height: canvasRowHeight },
      },
      element(
        "span",
        { className: "flex w-3.5 shrink-0 justify-center" },
        column.primary_key
          ? element(KeyRoundIcon, { className: "size-3 text-key" })
          : column.foreign_key
            ? element(LinkIcon, { className: "size-3 text-blueprint" })
            : column.unique
              ? element(FingerprintIcon, { className: "size-3 text-muted-foreground" })
              : null,
      ),
      element("span", { className: `truncate text-foreground ${column.primary_key ? "font-semibold" : ""}` }, column.name),
      element(
        "span",
        { className: "ml-auto shrink-0 text-muted-foreground" },
        column.type,
        column.nullable ? element("span", { className: "text-warning" }, "?") : null,
      ),
      element(Handle, { type: "source", position: Position.Left, id: `${column.id}-left`, className: "spike-handle" }),
      element(Handle, { type: "source", position: Position.Right, id: `${column.id}-right`, className: "spike-handle" }),
    ),
  );
  return element(
    "div",
    {
      className: `group/table rounded-lg border bg-card text-left font-mono text-[12px] shadow-sm ${selected ? "border-blueprint ring-2 ring-blueprint/25" : ""}`,
      style: {
        width: table.w,
        height: table.collapsed ? canvasHeaderHeight : canvasHeaderHeight + table.column_count * canvasRowHeight,
        "--table-color": tableColorToken(table.color),
      } as never,
    },
    element(
      "div",
      {
        className:
          "spike-table-header relative flex items-center gap-2 rounded-t-lg border-b border-t-[3px] border-t-(--table-color) bg-[color-mix(in_oklab,var(--table-color)_12%,var(--card))] px-3",
        style: { height: canvasHeaderHeight },
      },
      element("span", { className: "truncate font-semibold text-foreground" }, table.name),
      table.has_comment ? element("span", { className: "ml-auto flex shrink-0" }, element(MessageSquareIcon, { className: "size-3 text-muted-foreground" })) : null,
      element(Handle, { type: "source", position: Position.Left, id: "table-left", className: "spike-handle" }),
      element(Handle, { type: "source", position: Position.Right, id: "table-right", className: "spike-handle" }),
    ),
    table.collapsed ? null : rows,
  );
}

function GroupNode({ data, selected }: NodeProps): ReactNode {
  const group = (data as GroupNodeData).group;
  const color = tableColorToken(group.color);
  return element(
    "div",
    {
      className: "rounded-xl border-2 border-dashed",
      style: {
        width: group.w,
        height: group.h,
        borderColor: `color-mix(in oklab, ${color} ${selected ? 70 : 35}%, transparent)`,
        background: `color-mix(in oklab, ${color} 6%, transparent)`,
      },
    },
    element(
      "div",
      {
        className: "spike-group-header flex items-center gap-1.5 rounded-t-[10px] px-3 font-mono text-[12px] font-semibold text-foreground",
        style: { height: groupHeaderHeight, background: `color-mix(in oklab, ${color} 14%, transparent)` },
      },
      element("span", { className: "truncate" }, group.name),
    ),
  );
}

function RelationshipEdge({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps): ReactNode {
  const [path] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 10, offset: 20 });
  const showsLabels = (data as RelationshipEdgeData | undefined)?.showsLabels;
  return element(
    "g",
    null,
    element(BaseEdge, { path, className: "spike-relationship" }),
    showsLabels
      ? element("text", { x: sourceX + (sourcePosition === "right" ? 10 : -10), y: sourceY - 6, textAnchor: "middle", className: "spike-relationship-label" }, "*")
      : null,
    showsLabels
      ? element("text", { x: targetX + (targetPosition === "right" ? 10 : -10), y: targetY - 6, textAnchor: "middle", className: "spike-relationship-label" }, "1")
      : null,
  );
}

const nodeTypes = { table: TableNode, "table-collapsed": TableNode, "table-group": GroupNode };
const edgeTypes = { relationship: RelationshipEdge };

type Loaded = { nodes: SpikeNode[]; edges: SpikeEdge[] };

export function mountReactFlowCanvas(container: HTMLElement, tableCount: number): () => void {
  const recorder = new FrameRecorder();
  const status = {
    phase: "starting",
    error: "",
    loadMilliseconds: { generate: 0, open: 0, index: 0, firstRender: 0, firstFrame: 0, total: 0 },
    viewportRoundTrips: [] as number[],
    buildMilliseconds: [] as number[],
    stubCount: 0,
    missingHandleErrors: 0,
    positionMismatches: 0,
    dragCheck: "",
    lassoSelectedCount: 0,
  };
  let summary: SpikeDiagramSummary | null = null;
  let instance = null as ReactFlowInstance | null;
  let currentNodes: SpikeNode[] = [];
  let groupEntries: { x: number; y: number }[] = [];
  const core = startCoreWorker();

  function Canvas({ loaded }: { loaded: Loaded }): ReactNode {
    const [nodes, setNodes] = useState(loaded.nodes);
    currentNodes = nodes;
    const onNodesChange = useCallback(
      (changes: NodeChangeset) => setNodes((previous) => changes.applyTo(previous as never) as SpikeNode[]),
      [],
    );
    return element(
      ReactFlow,
      {
        nodes: nodes as never,
        edges: loaded.edges as never,
        nodeTypes,
        edgeTypes,
        onNodesChange,
        connectionMode: ConnectionMode.Loose,
        onlyRenderVisibleElements: true,
        minZoom: 0.02,
        maxZoom: 2,
        deleteKeyCode: null,
        disableKeyboardA11y: true,
        elevateNodesOnSelect: true,
        proOptions: { hideAttribution: true },
        onInit: (flowInstance: ReactFlowInstance) => {
          instance = flowInstance;
        },
        onNodeDragStop: (_event: unknown, node: { id: string }) => {
          const internal = instance?.getInternalNode(node.id);
          status.dragCheck = internal ? `moved to ${internal.internals.positionAbsolute.x.toFixed(0)},${internal.internals.positionAbsolute.y.toFixed(0)}` : "";
        },
        onSelectionChange: ({ nodes: selected }: { nodes: unknown[] }) => {
          status.lassoSelectedCount = selected.length;
        },
        onError: (code: string) => {
          if (code === "008") {
            status.missingHandleErrors++;
          }
        },
      },
      element(Background, { variant: BackgroundVariant.Lines, gap: 24, color: "var(--grid-line)", id: "fine" }),
      element(Background, { variant: BackgroundVariant.Lines, gap: 120, color: "var(--grid-line-strong)", id: "strong" }),
    );
  }

  function findPoint(predicate: (target: Element) => boolean): { x: number; y: number } | null {
    const bounds = container.getBoundingClientRect();
    for (let radius = 0; radius < Math.max(bounds.width, bounds.height) / 2; radius += 12) {
      for (let angle = 0; angle < 360; angle += radius === 0 ? 360 : 15) {
        const x = bounds.left + bounds.width / 2 + Math.cos((angle * Math.PI) / 180) * radius;
        const y = bounds.top + bounds.height / 2 + Math.sin((angle * Math.PI) / 180) * radius * 0.6;
        const target = document.elementFromPoint(x, y);
        if (target && predicate(target)) {
          return { x, y };
        }
      }
    }
    return null;
  }

  (window as unknown as { spike: unknown }).spike = {
    status,
    get summary() {
      return summary;
    },
    startRecording: () => recorder.start(),
    stopRecording: () => recorder.stop(),
    refreshInterval: () => recorder.refreshIntervalMilliseconds,
    setViewport: (viewport: { x: number; y: number; zoom: number }) => instance?.setViewport(viewport),
    getViewport: () => instance?.getViewport(),
    centerOnGroup: async (zoom: number) => {
      const middle = { x: (summary?.width ?? 0) / 2, y: (summary?.height ?? 0) / 2 };
      const group = [...groupEntries].sort((first, second) => Math.hypot(first.x - middle.x, first.y - middle.y) - Math.hypot(second.x - middle.x, second.y - middle.y))[0];
      if (!group) {
        return false;
      }
      await instance?.setViewport({ x: -(group.x + 60) * zoom + container.clientWidth / 2, y: -(group.y + 15) * zoom + container.clientHeight / 2, zoom });
      return true;
    },
    emptyPoint: () => findPoint((target) => target.classList.contains("react-flow__pane")),
    tableHeaderPoint: () => findPoint((target) => !!target.closest(".spike-table-header")),
    groupHeaderPoint: () => findPoint((target) => !!target.closest(".spike-group-header")),
    counts: () => ({
      domElements: document.getElementsByTagName("*").length,
      renderedNodes: document.querySelectorAll(".react-flow__node").length,
      renderedEdges: document.querySelectorAll(".react-flow__edge").length,
      renderedHandles: document.querySelectorAll(".react-flow__handle").length,
      storeNodes: currentNodes.length,
      storeEdges: 0,
      detail: "full",
    }),
  };

  const root = createRoot(container);
  void (async () => {
    try {
      const loadStarted = performance.now();
      await core.request("hello", { client_version: "0.0.0" });
      let started = performance.now();
      const generated = generateSpikeDiagram(tableCount);
      summary = generated.summary;
      const bytes = new TextEncoder().encode(JSON.stringify(generated.diagram)).buffer as ArrayBuffer;
      status.loadMilliseconds.generate = performance.now() - started;
      started = performance.now();
      await core.request("open", { bytes });
      status.loadMilliseconds.open = performance.now() - started;
      const { entries } = await core.request("index.get", {});
      setTableGroups(new Map(entries.map((entry) => [entry.id, entry.group_id])));
      groupEntries = entries.filter((entry) => entry.kind === "group");
      started = performance.now();
      const { render } = (await core.request("render.get", { scope: "all", detail: "full" })) as { render: RenderData[] };
      const built = buildFlowElements(render, {
        detail: "full",
        hasPrecomputedHandles: false,
        hasParentGroups: true,
        previousNodes: new Map(),
        previousEdges: new Map(),
        selectedIds: new Set(),
      });
      root.render(element(Canvas, { loaded: { nodes: built.nodes, edges: built.edges } }));
      while (!instance) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      await (instance as ReactFlowInstance).setViewport({ x: -(summary.width / 2) + container.clientWidth / 2, y: -(summary.height / 2) + container.clientHeight / 2, zoom: 1 });
      status.loadMilliseconds.firstRender = performance.now() - started;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      status.loadMilliseconds.firstFrame = performance.now() - started;
      status.loadMilliseconds.total = performance.now() - loadStarted;
      await recorder.measureRefreshInterval();
      status.phase = "ready";
    } catch (error) {
      status.error = String(error);
      status.phase = "failed";
    }
  })();
  return () => {
    root.unmount();
    core.close();
  };
}
