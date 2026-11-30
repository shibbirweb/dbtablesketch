<script lang="ts">
  // SPIKE-01 (#305): Svelte Flow on a generated diagram, in one of two setups:
  // - plain: every table goes into Svelte Flow once (render.get, full detail) and Svelte Flow's
  //   `onlyRenderVisibleElements` does all the culling;
  // - culled: our path from 11-ui-architecture.md (What is rendered): the core in its Web Worker,
  //   `viewport.set` with half a screen of margin at most every 100 ms during a gesture and once
  //   at its end, render data in, stubs for off-screen relationship ends, three levels of detail.
  // Both use the Svelte Flow settings the plan turns off (delete key, keyboard moves, selection
  // box, minimap) turned off, and our own lasso (Shift-drag on empty canvas).
  // `window.spike` gives Playwright the numbers and the helpers the scripted gestures need.
  import type { Detail, IndexEntry, RenderData } from "@dbtablesketch/core-protocol";
  import {
    Background,
    BackgroundVariant,
    ConnectionMode,
    SvelteFlow,
    useSvelteFlow,
    type NodeTargetEventWithPointer,
    type Viewport,
  } from "@xyflow/svelte";
  import { onDestroy, onMount, setContext } from "svelte";
  import { SvelteSet } from "svelte/reactivity";

  import { startCoreWorker, type CoreClient } from "#lib/core";

  import { FrameRecorder } from "./frame-recorder.ts";
  import { generateSpikeDiagram, type SpikeDiagramSummary } from "./generate-spike-diagram.ts";
  import SpikeGroupNode from "./spike-group-node.svelte";
  import SpikeLasso from "./spike-lasso.svelte";
  import SpikeRelationshipEdge from "./spike-relationship-edge.svelte";
  import { detailForZoom, type SpikeSettings } from "./spike-settings.ts";
  import SpikeTableCollapsedNode from "./spike-table-collapsed-node.svelte";
  import SpikeTableCompactNode from "./spike-table-compact-node.svelte";
  import SpikeTableNode from "./spike-table-node.svelte";
  import {
    buildFlowElements,
    setTableGroups,
    type SpikeEdge,
    type SpikeNode,
    type TableNodeData,
  } from "./spike-flow-elements.ts";

  let { settings }: { settings: SpikeSettings } = $props();

  const nodeTypes = {
    table: SpikeTableNode,
    "table-keys": SpikeTableNode,
    "table-compact": SpikeTableCompactNode,
    "table-collapsed": SpikeTableCollapsedNode,
    "table-group": SpikeGroupNode,
  };
  const edgeTypes = { relationship: SpikeRelationshipEdge };

  let nodes = $state.raw<SpikeNode[]>([]);
  let edges = $state.raw<SpikeEdge[]>([]);
  let container = $state<HTMLDivElement | null>(null);
  const lassoHighlightedIds = new SvelteSet<string>();
  setContext("lasso-highlighted-ids", lassoHighlightedIds);
  const selectedIds = new Set<string>();

  const flow = useSvelteFlow();
  const recorder = new FrameRecorder();
  let core: CoreClient | null = null;
  let lightIndex = $state.raw<IndexEntry[]>([]);
  let summary: SpikeDiagramSummary | null = null;
  let nodeKeys = new Map<string, { key: string; node: SpikeNode }>();
  let edgeKeys = new Map<string, { key: string; edge: SpikeEdge }>();
  let currentDetail: Detail = "full";

  // Numbers for the report.
  const status = $state({
    phase: "starting",
    error: "",
    loadMilliseconds: { generate: 0, open: 0, index: 0, firstRender: 0, firstFrame: 0, total: 0 },
    viewportRequests: 0,
    viewportRoundTrips: [] as number[],
    buildMilliseconds: [] as number[],
    storeNodeCount: 0,
    storeEdgeCount: 0,
    stubCount: 0,
    tableHandleEndCount: 0,
    detail: "full" as Detail,
    positionMismatches: 0,
    dragCheck: "",
    lassoSelectedCount: 0,
    missingHandleErrors: 0,
  });

  // Viewport subscription: latest wins, one request in flight.
  let isRequestInFlight = false;
  let hasPendingRequest = false;
  let lastRequestAt = 0;
  let throttleTimer: ReturnType<typeof setTimeout> | null = null;

  function viewRectangle(viewport: Viewport) {
    const width = (container?.clientWidth ?? 1280) / viewport.zoom;
    const height = (container?.clientHeight ?? 720) / viewport.zoom;
    const left = -viewport.x / viewport.zoom;
    const top = -viewport.y / viewport.zoom;
    // Half a screen of margin on each side (CV-03.2).
    return { x: left - width / 2, y: top - height / 2, w: width * 2, h: height * 2 };
  }

  async function requestViewport(): Promise<void> {
    if (!core || settings.setup !== "culled") {
      return;
    }
    if (isRequestInFlight) {
      hasPendingRequest = true;
      return;
    }
    isRequestInFlight = true;
    lastRequestAt = performance.now();
    const viewport = flow.getViewport();
    const detail = detailForZoom(settings, viewport.zoom);
    const started = performance.now();
    try {
      const { render } = await core.request("viewport.set", {
        rect: viewRectangle(viewport),
        zoom: viewport.zoom,
        detail,
      });
      status.viewportRequests++;
      status.viewportRoundTrips.push(performance.now() - started);
      applyRender(render, detail);
    } catch (error) {
      status.error = String(error);
    } finally {
      isRequestInFlight = false;
      if (hasPendingRequest) {
        hasPendingRequest = false;
        void requestViewport();
      }
    }
  }

  /** At most every throttle interval during a gesture (leading and trailing). */
  function requestViewportThrottled(): void {
    const sinceLast = performance.now() - lastRequestAt;
    if (sinceLast >= settings.viewportThrottleMilliseconds) {
      void requestViewport();
    } else if (!throttleTimer) {
      throttleTimer = setTimeout(() => {
        throttleTimer = null;
        void requestViewport();
      }, settings.viewportThrottleMilliseconds - sinceLast);
    }
  }

  function applyRender(render: RenderData[], detail: Detail): void {
    const started = performance.now();
    currentDetail = detail;
    status.detail = detail;
    const built = buildFlowElements(render, {
      detail,
      hasPrecomputedHandles: settings.hasPrecomputedHandles,
      hasParentGroups: settings.hasParentGroups,
      previousNodes: nodeKeys,
      previousEdges: edgeKeys,
      selectedIds,
    });
    nodeKeys = built.nodeKeys;
    edgeKeys = built.edgeKeys;
    nodes = built.nodes;
    edges = built.edges;
    status.buildMilliseconds.push(performance.now() - started);
    status.storeNodeCount = built.nodes.length;
    status.storeEdgeCount = built.edges.length;
    status.stubCount = built.stubCount;
    status.tableHandleEndCount = built.tableHandleEndCount;
  }

  /** Every table's absolute position in Svelte Flow must equal the core's (parent conversion). */
  function countPositionMismatches(): number {
    let mismatches = 0;
    for (const node of nodes) {
      const internal = flow.getInternalNode(node.id);
      const table = (node.data as TableNodeData).table;
      if (!internal || !table) {
        continue;
      }
      const absolute = internal.internals.positionAbsolute;
      if (Math.abs(absolute.x - table.x) > 0.5 || Math.abs(absolute.y - table.y) > 0.5) {
        mismatches++;
      }
    }
    return mismatches;
  }

  async function load(): Promise<void> {
    const loadStarted = performance.now();
    core = startCoreWorker();
    await core.request("hello", { client_version: "0.0.0" });
    let started = performance.now();
    const generated = generateSpikeDiagram(settings.tableCount);
    summary = generated.summary;
    const bytes = new TextEncoder().encode(JSON.stringify(generated.diagram)).buffer as ArrayBuffer;
    status.loadMilliseconds.generate = performance.now() - started;
    started = performance.now();
    await core.request("open", { bytes });
    status.loadMilliseconds.open = performance.now() - started;
    started = performance.now();
    lightIndex = (await core.request("index.get", {})).entries;
    setTableGroups(new Map(lightIndex.map((entry) => [entry.id, entry.group_id])));
    status.loadMilliseconds.index = performance.now() - started;

    // Start in the middle of the diagram.
    const width = container?.clientWidth ?? 1280;
    const height = container?.clientHeight ?? 720;
    const zoom = settings.initialZoom;
    await flow.setViewport({
      x: -(summary.width / 2) * zoom + width / 2,
      y: -(summary.height / 2) * zoom + height / 2,
      zoom,
    });

    started = performance.now();
    if (settings.setup === "plain") {
      const detail = settings.forcedDetail ?? "full";
      const { render } = await core.request("render.get", { scope: "all", detail });
      applyRender(render, detail);
    } else {
      // setViewport above may have started a request already; wait for it, then ask again.
      while (isRequestInFlight) {
        await new Promise((resolve) => setTimeout(resolve, 2));
      }
      await requestViewport();
    }
    status.loadMilliseconds.firstRender = performance.now() - started;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    status.loadMilliseconds.firstFrame = performance.now() - started;
    status.loadMilliseconds.total = performance.now() - loadStarted;
    await recorder.measureRefreshInterval();
    status.positionMismatches = countPositionMismatches();
    status.phase = "ready";
  }

  /** Our commit at the end of a drag: absolute positions, the group with all its members. */
  async function commitDrag({ targetNode }: Parameters<NodeTargetEventWithPointer<MouseEvent | TouchEvent, SpikeNode>>[0]): Promise<void> {
    if (!core || !targetNode) {
      return;
    }
    const internal = flow.getInternalNode(targetNode.id);
    if (!internal) {
      return;
    }
    const absolute = internal.internals.positionAbsolute;
    const entry = lightIndex.find((candidate) => candidate.id === targetNode.id);
    if (!entry) {
      return;
    }
    const deltaX = absolute.x - entry.x;
    const deltaY = absolute.y - entry.y;
    const moved = [entry, ...(entry.kind === "group" ? lightIndex.filter((candidate) => candidate.group_id === entry.id) : [])];
    const moves = moved.map((object) => ({ id: object.id, x: object.x + deltaX, y: object.y + deltaY }));
    await core.request("apply", { label: "Move", merge_key: null, ops: [{ op: "layout.move", moves }] });
    lightIndex = (await core.request("index.get", {})).entries;
    if (settings.setup === "culled") {
      await requestViewport();
    }
    // The core now holds what the canvas showed: every moved object at its new absolute position.
    const after = new Map(lightIndex.map((candidate) => [candidate.id, candidate]));
    const wrong = moves.filter((move) => {
      const now = after.get(move.id);
      return !now || Math.abs(now.x - move.x) > 0.5 || Math.abs(now.y - move.y) > 0.5;
    });
    status.positionMismatches = countPositionMismatches();
    status.dragCheck = `${entry.kind} moved by ${deltaX.toFixed(0)},${deltaY.toFixed(0)}: ${moves.length} objects sent, ${wrong.length} wrong in the core, ${status.positionMismatches} canvas mismatches`;
  }

  function selectFromLasso(ids: Set<string>): void {
    selectedIds.clear();
    for (const id of ids) {
      selectedIds.add(id);
    }
    status.lassoSelectedCount = ids.size;
    nodes = nodes.map((node) => {
      const isSelected = selectedIds.has(node.id);
      return node.selected === isSelected ? node : { ...node, selected: isSelected };
    });
  }

  function onFlowError(code: string, message: string): void {
    if (code === "008") {
      status.missingHandleErrors++;
    } else {
      console.warn(code, message);
    }
  }

  function findPoint(predicate: (element: Element) => boolean, avoidBottomRight = true): { x: number; y: number } | null {
    const bounds = container!.getBoundingClientRect();
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    for (let radius = 0; radius < Math.max(bounds.width, bounds.height) / 2; radius += 12) {
      for (let angle = 0; angle < 360; angle += radius === 0 ? 360 : 15) {
        const x = centerX + Math.cos((angle * Math.PI) / 180) * radius;
        const y = centerY + Math.sin((angle * Math.PI) / 180) * radius * 0.6;
        if (avoidBottomRight && x > bounds.right - 220 && y > bounds.bottom - 160) {
          continue;
        }
        const element = document.elementFromPoint(x, y);
        if (element && predicate(element)) {
          return { x, y };
        }
      }
    }
    return null;
  }

  onMount(() => {
    (window as unknown as { spike: unknown }).spike = {
      status,
      settings,
      get summary() {
        return summary;
      },
      startRecording: () => recorder.start(),
      stopRecording: () => recorder.stop(),
      refreshInterval: () => recorder.refreshIntervalMilliseconds,
      setViewport: (viewport: Viewport) => flow.setViewport(viewport),
      /** Centers the group nearest the diagram's middle under the screen's middle, at a zoom. */
      centerOnGroup: async (zoom: number) => {
        const middle = { x: (summary?.width ?? 0) / 2, y: (summary?.height ?? 0) / 2 };
        const groups = lightIndex.filter((entry) => entry.kind === "group");
        groups.sort((first, second) => Math.hypot(first.x - middle.x, first.y - middle.y) - Math.hypot(second.x - middle.x, second.y - middle.y));
        const group = groups[0];
        if (!group) {
          return false;
        }
        const width = container?.clientWidth ?? 1280;
        const height = container?.clientHeight ?? 720;
        await flow.setViewport({ x: -(group.x + 60) * zoom + width / 2, y: -(group.y + 15) * zoom + height / 2, zoom });
        return true;
      },
      getViewport: () => flow.getViewport(),
      /** A point on empty canvas near the middle, to start a pan or a lasso. */
      emptyPoint: () => findPoint((element) => element.classList.contains("svelte-flow__pane")),
      /** A point on a table's header near the middle, to start a drag. */
      tableHeaderPoint: () => findPoint((element) => !!element.closest(".spike-table-header")),
      /** A point on a group's header, to drag a group. */
      groupHeaderPoint: () => findPoint((element) => !!element.closest(".spike-group-header")),
      counts: () => ({
        domElements: document.getElementsByTagName("*").length,
        renderedNodes: document.querySelectorAll(".svelte-flow__node").length,
        renderedEdges: document.querySelectorAll(".svelte-flow__edge").length,
        renderedHandles: document.querySelectorAll(".svelte-flow__handle").length,
        storeNodes: nodes.length,
        storeEdges: edges.length,
        lightIndexEntries: lightIndex.length,
        detail: currentDetail,
      }),
    };
    load().catch((error: unknown) => {
      status.error = String(error);
      status.phase = "failed";
    });
  });

  onDestroy(() => {
    core?.close();
  });
</script>

<div bind:this={container} class="relative h-full w-full bg-canvas" data-spike-phase={status.phase}>
  <SvelteFlow
    bind:nodes
    bind:edges
    {nodeTypes}
    {edgeTypes}
    connectionMode={ConnectionMode.Loose}
    onlyRenderVisibleElements={settings.onlyRenderVisibleElements}
    minZoom={0.02}
    maxZoom={2}
    deleteKey={null}
    disableKeyboardA11y
    selectionOnDrag={false}
    selectionKey={null}
    multiSelectionKey="Shift"
    elevateNodesOnSelect
    proOptions={{ hideAttribution: true }}
    onmove={() => requestViewportThrottled()}
    onmoveend={() => void requestViewport()}
    onnodedragstop={(event) => void commitDrag(event)}
    onflowerror={onFlowError}
  >
    <Background variant={BackgroundVariant.Lines} gap={24} patternColor="var(--grid-line)" id="fine" />
    <Background variant={BackgroundVariant.Lines} gap={120} patternColor="var(--grid-line-strong)" id="strong" />
  </SvelteFlow>
  <SpikeLasso {container} {lightIndex} highlightedIds={lassoHighlightedIds} onselect={selectFromLasso} />
  <div class="pointer-events-none absolute top-2 left-2 rounded bg-card/90 px-2 py-1 font-mono text-[11px] text-muted-foreground shadow">
    {settings.setup} {settings.tableCount} tables, {status.detail}, {status.storeNodeCount} nodes in store, {status.stubCount} stubs, {status.phase} {status.error}
  </div>
</div>

<style>
  :global(.spike-handle) {
    width: 8px;
    height: 8px;
    border: 0;
    background: var(--blueprint);
    opacity: 0;
  }
  :global(.svelte-flow__node:hover .spike-handle),
  :global(.svelte-flow__node.selected .spike-handle) {
    opacity: 1;
  }
  :global(.spike-relationship) {
    stroke: var(--blueprint);
    stroke-width: 1.5;
  }
  :global(.spike-relationship-label) {
    fill: var(--blueprint);
    font: 600 11px ui-monospace, monospace;
  }
  :global(.svelte-flow__node-table-group) {
    pointer-events: none;
  }
  :global(.svelte-flow__node-table-group .spike-group-header) {
    pointer-events: auto;
    cursor: grab;
  }
</style>
