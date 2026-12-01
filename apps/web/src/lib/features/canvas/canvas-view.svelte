<script lang="ts">
  // The canvas on Svelte Flow behind the viewport subscription (11-ui-architecture.md, Canvas;
  // D5, D11). The view rectangle plus half a screen of margin goes to the core as `viewport.set`
  // at most every 100 ms while it moves and once when it stops (CV-03); the answer and every
  // `changed` patch fill the RenderCache, and the adapter turns that into nodes and edges at the
  // level of detail for the zoom. Large answers are drawn in batches with a progress note
  // (CV-16). The Svelte Flow features that would change the diagram without the core are off:
  // its delete key, keyboard moves, selection box and minimap (no keys rather than `null`, which
  // Svelte Flow 2.0.3 turns into empty key triggers that warn on every key press). Holding Space
  // pans with its default activation key.
  import "@xyflow/svelte/dist/base.css";

  import type { Detail, Id, Rect } from "@dbtablesketch/core-protocol";
  import {
    Background,
    BackgroundVariant,
    ConnectionMode,
    SvelteFlow,
    useSvelteFlow,
    type NodeTargetEventWithPointer,
    type Viewport,
  } from "@xyflow/svelte";
  import { onDestroy, onMount, untrack } from "svelte";

  import { isTyping } from "#lib/commands/shortcuts.ts";
  import { useTableActions } from "#lib/commands/table-actions.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { CoreSession } from "#lib/state/core-session.svelte.ts";
  import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import type { RenderCache } from "#lib/state/render-cache.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";
  import {
    clampZoom,
    maximumZoom,
    minimumZoom,
    useViewportState,
  } from "#lib/state/viewport-state.svelte.ts";

  import { detailForZoom, snapStep, snapToStep } from "./canvas-geometry.ts";
  import { useCanvasState } from "./canvas-state.svelte.ts";
  import RelationshipEdgeView from "./edges/relationship-edge.svelte";
  import {
    buildFlowElements,
    type BuiltElements,
    type CanvasNode,
    type RelationshipEdge,
  } from "./flow-elements.ts";
  import GroupRegionNode from "./nodes/group-region-node.svelte";
  import StickyNoteNode from "./nodes/sticky-note-node.svelte";
  import TableCollapsedNode from "./nodes/table-collapsed-node.svelte";
  import TableCompactNode from "./nodes/table-compact-node.svelte";
  import TableNodeView from "./nodes/table-node.svelte";
  import TablePlacement from "./table-placement.svelte";

  type Props = {
    session: CoreSession;
    index: DiagramIndex;
    renderCache: RenderCache;
    /** Changes when another document is opened and its light index has loaded. */
    documentVersion: number;
  };

  let { session, index, renderCache, documentVersion }: Props = $props();

  const nodeTypes = {
    table: TableNodeView,
    "table-keys": TableNodeView,
    "table-compact": TableCompactNode,
    "table-collapsed": TableCollapsedNode,
    "group-region": GroupRegionNode,
    "sticky-note": StickyNoteNode,
  };
  const edgeTypes = { relationship: RelationshipEdgeView };
  /** New nodes added per frame while a large view fills in (CV-16). */
  const nodesPerBatch = 150;
  const viewportThrottleMilliseconds = 100;

  const flow = useSvelteFlow();
  const canvas = useCanvasState();
  const layout = useLayoutState();
  const selection = useSelectionState();
  const viewport = useViewportState();
  const actions = useTableActions();

  let container = $state<HTMLDivElement | null>(null);
  let nodes = $state.raw<CanvasNode[]>([]);
  let edges = $state.raw<RelationshipEdge[]>([]);
  let flowViewport = $state<Viewport>({ x: 0, y: 0, zoom: 1 });
  let isSpaceHeld = $state(false);
  let isReady = $state(false);
  let reusableNodes: BuiltElements["reusableNodes"] = new Map();
  let reusableEdges: BuiltElements["reusableEdges"] = new Map();
  /** Positions and widths a gesture gave, kept until the core has them (Interaction rules). */
  // Not reactive on purpose: `localBoxesVersion` says when to rebuild.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const localBoxes = new Map<Id, { x: number; y: number; width?: number }>();
  let localBoxesVersion = $state(0);
  let drawGeneration = 0;

  const detail = $derived<Detail>(detailForZoom(flowViewport.zoom));
  const areTablesDraggable = $derived(
    canvas.isEditable && canvas.tool === "select" && !isSpaceHeld,
  );

  // --- Viewport subscription (What is rendered) ---

  let isRequestInFlight = false;
  let hasPendingRequest = false;
  let lastRequestAt = 0;
  let throttleTimer: ReturnType<typeof setTimeout> | null = null;

  /** The view rectangle with half a screen of margin on each side (CV-03.2). */
  function subscriptionRect(view: Viewport): Rect {
    const width = (container?.clientWidth ?? 1280) / view.zoom;
    const height = (container?.clientHeight ?? 720) / view.zoom;
    return {
      x: -view.x / view.zoom - width / 2,
      y: -view.y / view.zoom - height / 2,
      w: width * 2,
      h: height * 2,
    };
  }

  /** One request in flight; the newest view wins. */
  async function requestViewport(): Promise<void> {
    if (!isReady) {
      return;
    }
    if (isRequestInFlight) {
      hasPendingRequest = true;
      return;
    }
    isRequestInFlight = true;
    lastRequestAt = performance.now();
    const view = flow.getViewport();
    const rect = subscriptionRect(view);
    const level = detailForZoom(view.zoom);
    try {
      const render = await session.setViewport({ rect, zoom: view.zoom, detail: level });
      renderCache.replace(render, rect, level);
    } catch {
      // No document (closing) or a refused request: the next move asks again.
    } finally {
      isRequestInFlight = false;
      if (hasPendingRequest) {
        hasPendingRequest = false;
        void requestViewport();
      }
    }
  }

  /** At most every 100 ms during a gesture, and once after it stops (leading and trailing). */
  function requestViewportThrottled(): void {
    const sinceLast = performance.now() - lastRequestAt;
    if (throttleTimer) {
      clearTimeout(throttleTimer);
    }
    if (sinceLast >= viewportThrottleMilliseconds) {
      void requestViewport();
    }
    throttleTimer = setTimeout(
      () => {
        throttleTimer = null;
        void requestViewport();
      },
      Math.max(viewportThrottleMilliseconds - sinceLast, viewportThrottleMilliseconds),
    );
  }

  $effect(() => {
    const view = flowViewport;
    untrack(() => {
      viewport.update(view);
      requestViewportThrottled();
    });
  });

  // --- Nodes and edges from the render cache (Performance rules) ---

  $effect(() => {
    const objects = renderCache.objects;
    const level = renderCache.detail;
    const selectedIds = selection.selectedIdSet;
    const isDraggable = areTablesDraggable;
    const areCommentsShown = layout.areCommentsShown;
    void localBoxesVersion;
    untrack(() => {
      const built = buildFlowElements(objects.values(), {
        detail: level,
        selectedIds,
        areTablesDraggable: isDraggable,
        areCommentsShown,
        localBoxes,
        previousNodes: reusableNodes,
        previousEdges: reusableEdges,
      });
      reusableNodes = built.reusableNodes;
      reusableEdges = built.reusableEdges;
      showInBatches(built.nodes, built.edges);
    });
  });

  /**
   * Hands the nodes to Svelte Flow. When many are new (opening a big diagram, zooming far out),
   * they are added a batch per frame so the page keeps responding, with a progress note (CV-16).
   */
  function showInBatches(allNodes: CanvasNode[], allEdges: RelationshipEdge[]): void {
    const generation = ++drawGeneration;
    const shownIds = new Set(nodes.map((node) => node.id));
    const kept = allNodes.filter((node) => shownIds.has(node.id));
    const added = allNodes.filter((node) => !shownIds.has(node.id));
    if (added.length <= nodesPerBatch) {
      nodes = allNodes;
      edges = allEdges;
      canvas.drawingProgress = null;
      return;
    }
    let drawn = 0;
    const drawBatch = () => {
      if (generation !== drawGeneration) {
        return;
      }
      drawn = Math.min(added.length, drawn + nodesPerBatch);
      const partial = [...kept, ...added.slice(0, drawn)];
      const partialIds = new Set(partial.map((node) => node.id));
      nodes = partial;
      edges = allEdges.filter((edge) => partialIds.has(edge.source) && partialIds.has(edge.target));
      canvas.drawingProgress = drawn < added.length ? { drawn, total: added.length } : null;
      if (drawn < added.length) {
        requestAnimationFrame(drawBatch);
      }
    };
    drawBatch();
  }

  // --- Gestures: selection, moving and resizing (Interaction rules) ---

  function handleNodeClick({ node, event }: { node: CanvasNode; event: MouseEvent | TouchEvent }) {
    if (node.type === "group-region" || node.type === "sticky-note") {
      return;
    }
    if ("shiftKey" in event && event.shiftKey) {
      selection.toggle(node.id);
    } else {
      selection.select(node.id);
    }
  }

  function rememberDraggedBoxes(draggedNodes: CanvasNode[]) {
    for (const node of draggedNodes) {
      localBoxes.set(node.id, {
        ...localBoxes.get(node.id),
        x: node.position.x,
        y: node.position.y,
      });
    }
  }

  const handleDragStart: NodeTargetEventWithPointer<MouseEvent | TouchEvent, CanvasNode> = ({
    targetNode,
    nodes: draggedNodes,
    event,
  }) => {
    rememberDraggedBoxes(draggedNodes);
    if (
      targetNode &&
      !selection.isSelected(targetNode.id) &&
      !("shiftKey" in event && event.shiftKey)
    ) {
      selection.select(targetNode.id);
    }
  };

  const handleDrag: NodeTargetEventWithPointer<MouseEvent | TouchEvent, CanvasNode> = ({
    nodes: draggedNodes,
  }) => rememberDraggedBoxes(draggedNodes);

  /** One `layout.move` when the drag ends; if the core refuses, the tables move back. */
  const handleDragStop: NodeTargetEventWithPointer<MouseEvent | TouchEvent, CanvasNode> = async ({
    nodes: draggedNodes,
  }) => {
    rememberDraggedBoxes(draggedNodes);
    const moves = draggedNodes
      .filter((node) => node.type !== "group-region" && node.type !== "sticky-note")
      .map((node) => {
        const internal = flow.getInternalNode(node.id);
        const position = internal?.internals.positionAbsolute ?? node.position;
        return { id: node.id, x: position.x, y: position.y };
      })
      .filter((move) => {
        const entry = index.get(move.id);
        return !entry || Math.round(move.x) !== entry.x || Math.round(move.y) !== entry.y;
      });
    const isMoved = await actions.moveTables(moves);
    for (const node of draggedNodes) {
      localBoxes.delete(node.id);
    }
    if (!isMoved) {
      reusableNodes = new Map();
    }
    localBoxesVersion += 1;
  };

  async function resizeTable(tableId: Id, x: number, width: number): Promise<void> {
    const entry = index.get(tableId);
    const snappedWidth = layout.isSnapToGridOn ? snapToStep(width) : width;
    localBoxes.set(tableId, { x, y: entry?.y ?? 0, width: snappedWidth });
    const isResized = await actions.resizeTable(tableId, x, snappedWidth);
    localBoxes.delete(tableId);
    if (!isResized) {
      reusableNodes = new Map();
    }
    localBoxesVersion += 1;
  }

  canvas.callbacks.resizeTable = resizeTable;

  // --- Zoom with the wheel and pinch, pan with two fingers (CV-01) ---

  /**
   * A mouse wheel moves in notches (whole lines, or steps of 120 in `wheelDelta`); a trackpad
   * sends small, uneven pixel deltas, which pan the view instead (CV-01.3).
   */
  function isMouseWheel(event: WheelEvent): boolean {
    const wheelDelta = (event as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY;
    return (
      event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL ||
      (event.deltaX === 0 &&
        wheelDelta !== undefined &&
        wheelDelta !== 0 &&
        wheelDelta % 120 === 0 &&
        Math.abs(event.deltaY) >= 50)
    );
  }

  function handleWheel(event: WheelEvent) {
    if (event.target instanceof HTMLElement && event.target.closest(".nowheel")) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const view = flow.getViewport();
    const isPinchOrZoomKey = event.ctrlKey || event.metaKey;
    if (!isPinchOrZoomKey && !isMouseWheel(event)) {
      void flow.setViewport({
        x: view.x - event.deltaX,
        y: view.y - event.deltaY,
        zoom: view.zoom,
      });
      return;
    }
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY;
    // Pinch deltas are small and frequent; wheel notches are large. Both scale smoothly.
    const sensitivity = isPinchOrZoomKey ? 0.01 : 0.0025;
    const zoom = clampZoom(view.zoom * Math.exp(-pixels * sensitivity));
    const bounds = container!.getBoundingClientRect();
    const pointerX = event.clientX - bounds.left;
    const pointerY = event.clientY - bounds.top;
    void flow.setViewport({
      x: pointerX - ((pointerX - view.x) * zoom) / view.zoom,
      y: pointerY - ((pointerY - view.y) * zoom) / view.zoom,
      zoom,
    });
  }

  // --- Hold Space to pan (CV-17.3) ---

  function handleKeyDown(event: KeyboardEvent) {
    if (event.code === "Space" && !isTyping(event.target) && !event.repeat) {
      isSpaceHeld = true;
    }
  }

  function handleKeyUp(event: KeyboardEvent) {
    if (event.code === "Space") {
      isSpaceHeld = false;
    }
  }

  // --- Start: the saved view or fit to view, then the first subscription ---

  onMount(() => {
    const element = container!;
    element.addEventListener("wheel", handleWheel, { passive: false, capture: true });
    const resizeObserver = new ResizeObserver(() => {
      viewport.resize(element.clientWidth, element.clientHeight);
      requestViewportThrottled();
    });
    resizeObserver.observe(element);
    viewport.resize(element.clientWidth, element.clientHeight);
    viewport.attach({
      setViewport: (next, duration) =>
        void flow.setViewport(next, duration > 0 ? { duration } : undefined),
    });
    return () => {
      element.removeEventListener("wheel", handleWheel, { capture: true });
      resizeObserver.disconnect();
      viewport.attach(null);
    };
  });

  // Every document opened in the session (open, restore, Edit here) starts a fresh view.
  $effect(() => {
    const version = documentVersion;
    untrack(() => {
      if (version === 0) {
        return;
      }
      renderCache.clear();
      reusableNodes = new Map();
      reusableEdges = new Map();
      isReady = true;
      const saved = viewport.restore();
      if (saved) {
        void flow.setViewport(saved);
      } else {
        viewport.fitTo(index.bounds(), true);
      }
      void requestViewport();
    });
  });

  // A change moved something across the rectangle: ask for it again.
  $effect(() => {
    if (renderCache.refreshRequests > 0) {
      untrack(() => void requestViewport());
    }
  });

  onDestroy(() => {
    if (throttleTimer) {
      clearTimeout(throttleTimer);
    }
    drawGeneration += 1;
  });

  const cursorClass = $derived(isSpaceHeld || canvas.tool === "pan" ? "canvas-pan-cursor" : "");
</script>

<svelte:window
  onkeydown={handleKeyDown}
  onkeyup={handleKeyUp}
  onblur={() => (isSpaceHeld = false)}
/>

<div
  bind:this={container}
  class="diagram-canvas relative h-full w-full bg-canvas {cursorClass}"
  data-detail={detail}
  data-testid="diagram-canvas"
>
  <SvelteFlow
    bind:nodes
    bind:edges
    bind:viewport={flowViewport}
    {nodeTypes}
    {edgeTypes}
    connectionMode={ConnectionMode.Loose}
    onlyRenderVisibleElements
    minZoom={minimumZoom}
    maxZoom={maximumZoom}
    deleteKey={[]}
    disableKeyboardA11y
    selectionOnDrag={false}
    selectionKey={[]}
    multiSelectionKey="Shift"
    elevateNodesOnSelect
    nodesConnectable={false}
    zoomOnScroll={false}
    zoomOnDoubleClick={false}
    panOnScroll={false}
    snapGrid={layout.isSnapToGridOn ? [snapStep, snapStep] : undefined}
    proOptions={{ hideAttribution: true }}
    ariaLabelConfig={{
      "node.a11yDescription.default": messages.canvas.help,
      "node.a11yDescription.keyboardDisabled": messages.canvas.help,
    }}
    onnodeclick={handleNodeClick}
    onpaneclick={() => selection.clear()}
    onnodedragstart={handleDragStart}
    onnodedrag={handleDrag}
    onnodedragstop={handleDragStop}
  >
    <Background
      variant={BackgroundVariant.Dots}
      gap={24}
      size={1.5}
      patternColor="var(--grid-dot)"
    />
  </SvelteFlow>

  {#if canvas.isPlacingTable}
    <TablePlacement {container} />
  {/if}

  {#if canvas.drawingProgress}
    <p
      role="status"
      class="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 rounded-md border bg-card/95 px-2.5 py-1 font-mono text-xs text-muted-foreground shadow"
      data-testid="drawing-progress"
    >
      {messages.canvas.drawingTables(canvas.drawingProgress.drawn, canvas.drawingProgress.total)}
    </p>
  {/if}

  {#if isReady && index.entries.size === 0 && !canvas.isPlacingTable}
    <p
      class="pointer-events-none absolute top-1/2 left-1/2 max-w-xs -translate-1/2 text-center text-sm text-muted-foreground"
    >
      {messages.canvas.emptyDiagram}
    </p>
  {/if}
</div>

<style>
  .diagram-canvas :global(.svelte-flow) {
    background: transparent;
  }
  .diagram-canvas :global(.svelte-flow__node:hover .table-node) {
    outline: 2px solid color-mix(in oklab, var(--blueprint) 45%, transparent);
    outline-offset: 2px;
  }
  .diagram-canvas :global(.table-handle) {
    width: 8px;
    height: 8px;
    min-width: 0;
    min-height: 0;
    border: 0;
    background: var(--blueprint);
    opacity: 0;
  }
  .diagram-canvas :global(.svelte-flow__node:hover .table-handle),
  .diagram-canvas :global(.svelte-flow__node.selected .table-handle) {
    opacity: 1;
  }
  .diagram-canvas :global(.relationship-line) {
    stroke: var(--blueprint);
    stroke-width: 1.5;
  }
  .diagram-canvas :global(.relationship-label) {
    fill: var(--blueprint);
    font:
      600 11px ui-monospace,
      monospace;
  }
  .diagram-canvas :global(.table-resize-edge) {
    border-color: transparent;
    border-width: 4px;
  }
  .diagram-canvas :global(.table-resize-edge:hover) {
    border-color: color-mix(in oklab, var(--blueprint) 60%, transparent);
  }
  .canvas-pan-cursor :global(.svelte-flow__pane),
  .canvas-pan-cursor :global(.svelte-flow__node) {
    cursor: grab;
  }
  .canvas-pan-cursor :global(.svelte-flow__pane.dragging) {
    cursor: grabbing;
  }
</style>
