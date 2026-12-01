<script lang="ts">
  // The canvas on Svelte Flow behind the viewport subscription (11-ui-architecture.md, Canvas;
  // D5, D11). The view rectangle plus half a screen of margin goes to the core as `viewport.set`
  // at most every 100 ms while it moves and once when it stops (CV-03); the answer and every
  // `changed` patch fill the RenderCache, and the adapter turns that into nodes and edges at the
  // level of detail for the zoom. Large answers are drawn in batches with a progress note
  // (CV-16). Relationships are drawn by dragging from a column's connection point to another
  // column at the full level (RL-01); Svelte Flow draws the dashed line while dragging and never
  // connects anything itself: the row under the pointer at the drop is the target. A selected
  // line gets its popup beside its bend point (RL-03) and a right-click its context menu (RL-05).
  // The Svelte Flow features that would change the diagram without the core are off:
  // its delete key, keyboard moves, selection box and minimap (no keys rather than `null`, which
  // Svelte Flow 2.0.3 turns into empty key triggers that warn on every key press). Holding Space
  // pans with its default activation key.
  import "@xyflow/svelte/dist/base.css";

  import type {
    Detail,
    Id,
    Rect,
    RelationshipRender,
    TableRender,
  } from "@dbtablesketch/core-protocol";
  import {
    Background,
    BackgroundVariant,
    ConnectionLineType,
    ConnectionMode,
    SvelteFlow,
    useSvelteFlow,
    type NodeTargetEventWithPointer,
    type OnConnectStartParams,
    type Viewport,
  } from "@xyflow/svelte";
  import { onDestroy, onMount, untrack } from "svelte";

  import { mode } from "@dbtablesketch/ui/theme.js";

  import { useRelationshipActions } from "#lib/commands/relationship-actions.svelte.ts";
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
  import RelationshipContextMenu from "./relationship-context-menu.svelte";
  import { areLinked, type LinkEnd } from "./relationship-kinds.ts";
  import RelationshipPopup from "./relationship-popup.svelte";
  import {
    choosePopupPlacement,
    fitsExpanded,
    popupPosition,
    type PopupPlacement,
    type ScreenRect,
  } from "./relationship-popup-placement.ts";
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
  const relationshipActions = useRelationshipActions();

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
  /** Drawing needs every column's connection point, so the full level only (Anchors). */
  const canDrawRelationships = $derived(areTablesDraggable && detail === "full");
  let viewSize = $state({ width: 0, height: 0 });

  // --- Viewport subscription (What is rendered) ---

  let isRequestInFlight = false;
  let hasPendingRequest = false;
  let lastRequestAt = 0;
  let throttleTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * The view rectangle grown by `marginShare` of a screen on each side: half a screen for the
   * subscription (CV-03.2). The size comes from the resize observer, so a pan never reads the
   * layout (PF-01.4).
   */
  function viewRectWithMargin(view: Viewport, marginShare: number): Rect {
    const width = (viewSize.width || 1280) / view.zoom;
    const height = (viewSize.height || 720) / view.zoom;
    return {
      x: -view.x / view.zoom - width * marginShare,
      y: -view.y / view.zoom - height * marginShare,
      w: width * (1 + marginShare * 2),
      h: height * (1 + marginShare * 2),
    };
  }

  function subscriptionRect(view: Viewport): Rect {
    return viewRectWithMargin(view, 0.5);
  }

  /** The rectangle and level last asked for; a pan inside it needs no new answer. */
  let lastRequest: { rect: Rect; detail: Detail } | null = null;

  /**
   * Whether the core's last answer still covers the view with a quarter screen to spare at the
   * same level of detail, so a pan does not ask again on every step (PF-01.4): with half a
   * screen of margin, a new answer is needed only after about a quarter screen of panning.
   */
  function isViewCovered(view: Viewport): boolean {
    if (!lastRequest || lastRequest.detail !== detailForZoom(view.zoom)) {
      return false;
    }
    const needed = viewRectWithMargin(view, 0.25);
    const covered = lastRequest.rect;
    return (
      needed.x >= covered.x &&
      needed.y >= covered.y &&
      needed.x + needed.w <= covered.x + covered.w &&
      needed.y + needed.h <= covered.y + covered.h
    );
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
    lastRequest = { rect, detail: level };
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

  /**
   * At most every 100 ms during a gesture, and once after it stops (leading and trailing), and
   * only once the view nears the edge of what the core last sent.
   */
  function requestViewportThrottled(): void {
    if (isViewCovered(flow.getViewport())) {
      return;
    }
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
    const selectedRelationshipId = selection.selectedRelationshipId;
    const relationshipStyle = session.relationshipStyle;
    const isDraggable = areTablesDraggable;
    const areCommentsShown = layout.areCommentsShown;
    void localBoxesVersion;
    untrack(() => {
      const built = buildFlowElements(objects.values(), {
        detail: level,
        selectedIds,
        selectedRelationshipId,
        relationshipStyle,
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

  /** Whether two lists hold the same objects in the same order. */
  function isSameList<Element>(first: readonly Element[], second: readonly Element[]): boolean {
    return (
      first.length === second.length &&
      first.every((element, position) => element === second[position])
    );
  }

  /**
   * The elements in the order they were shown, new ones last. Each core answer lists objects in
   * its own order; handing Svelte Flow a new order makes it move every mounted node and line in
   * the page, the longest task of a pan at 15% (PF-01.4, 2026-12-02).
   */
  function inStableOrder<Element extends { id: string }>(
    built: Element[],
    shown: readonly Element[],
  ): Element[] {
    const shownPositions = new Map(shown.map((element, position) => [element.id, position]));
    const kept = built
      .filter((element) => shownPositions.has(element.id))
      .sort((first, second) => shownPositions.get(first.id)! - shownPositions.get(second.id)!);
    return [...kept, ...built.filter((element) => !shownPositions.has(element.id))];
  }

  /**
   * Hands the nodes to Svelte Flow. When many are new (opening a big diagram, zooming far out),
   * they are added a batch per frame so the page keeps responding, with a progress note (CV-16).
   */
  function showInBatches(builtNodes: CanvasNode[], builtEdges: RelationshipEdge[]): void {
    const generation = ++drawGeneration;
    const allEdges = inStableOrder(builtEdges, edges);
    const shownPositions = new Map(nodes.map((node, position) => [node.id, position]));
    const kept = builtNodes
      .filter((node) => shownPositions.has(node.id))
      .sort((first, second) => shownPositions.get(first.id)! - shownPositions.get(second.id)!);
    const added = builtNodes.filter((node) => !shownPositions.has(node.id));
    const allNodes = [...kept, ...added];
    if (added.length <= nodesPerBatch) {
      // An answer that changed nothing on the canvas (a pan inside what is drawn already) leaves
      // Svelte Flow alone, so it does not walk every node and line again (PF-01.4).
      if (!isSameList(allNodes, nodes)) {
        nodes = allNodes;
      }
      if (!isSameList(allEdges, edges)) {
        edges = allEdges;
      }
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

  // --- Relationships: drawing (RL-01), the selected line (RL-03, RL-04), the menu (RL-05) ---

  function tableRenderOf(tableId: Id): TableRender | undefined {
    const data = renderCache.objects.get(tableId);
    return data?.kind === "table" ? data : undefined;
  }

  function linkEndOf(tableId: Id, columnId: Id): (LinkEnd & { label: string }) | null {
    const table = tableRenderOf(tableId);
    const column = table?.columns.find((candidate) => candidate.id === columnId);
    if (!table || !column) {
      return null;
    }
    return {
      tableId,
      columnId,
      isPrimaryKey: column.primary_key,
      isNullable: column.nullable,
      label: `${table.name}.${column.name}`,
    };
  }

  let connectionSource: { tableId: Id; columnId: Id } | null = null;

  function handleConnectStart(_event: MouseEvent | TouchEvent, params: OnConnectStartParams) {
    const columnId = params.handleId?.replace(/-(left|right)$/, "");
    connectionSource =
      params.nodeId && columnId && columnId !== "table"
        ? { tableId: params.nodeId, columnId }
        : null;
    canvas.isConnecting = connectionSource !== null;
  }

  /** The drop: the column row under the pointer is the target; anywhere else makes nothing. */
  function handleConnectEnd(event: MouseEvent | TouchEvent) {
    canvas.isConnecting = false;
    const source = connectionSource;
    connectionSource = null;
    const point = "changedTouches" in event ? event.changedTouches[0] : event;
    if (!source || !point) {
      return;
    }
    const row = document
      .elementFromPoint(point.clientX, point.clientY)
      ?.closest<HTMLElement>("[data-column-row]");
    const targetTableId = row?.closest<HTMLElement>("[data-table-node]")?.dataset.tableNode;
    const targetColumnId = row?.dataset.columnRow;
    if (!targetTableId || !targetColumnId || targetColumnId === source.columnId) {
      return;
    }
    const sourceEnd = linkEndOf(source.tableId, source.columnId);
    const targetEnd = linkEndOf(targetTableId, targetColumnId);
    if (!sourceEnd || !targetEnd) {
      return;
    }
    const relationships = [...renderCache.objects.values()].filter(
      (data): data is RelationshipRender => data.kind === "relationship",
    );
    void relationshipActions.link(
      sourceEnd,
      targetEnd,
      { source: sourceEnd.label, target: targetEnd.label },
      areLinked(relationships, source.columnId, targetColumnId),
    );
  }

  const selectedRelationship = $derived.by(() => {
    const relationshipId = selection.selectedRelationshipId;
    const data = relationshipId ? renderCache.objects.get(relationshipId) : undefined;
    return data?.kind === "relationship" ? data : null;
  });

  // The rows at both ends of every highlighted line are highlighted, as in the design preview:
  // the selected line's (RL-04) and every line of a selected table (CV-09).
  $effect(() => {
    const relationshipId = selection.selectedRelationshipId;
    const selectedIds = selection.selectedIdSet;
    const objects = renderCache.objects;
    untrack(() => {
      // A plain set built once and handed over whole; the state holds it raw.
      // eslint-disable-next-line svelte/prefer-svelte-reactivity
      const columnIds = new Set<Id>();
      for (const data of objects.values()) {
        if (
          data.kind === "relationship" &&
          (data.id === relationshipId ||
            selectedIds.has(data.from.table_id) ||
            selectedIds.has(data.to.table_id))
        ) {
          columnIds.add(data.from.column_id);
          columnIds.add(data.to.column_id);
        }
      }
      const current = canvas.highlightedColumnIds;
      if (current.size !== columnIds.size || [...columnIds].some((id) => !current.has(id))) {
        canvas.highlightedColumnIds = columnIds;
      }
    });
  });

  $effect(() => {
    if (!selection.selectedRelationshipId) {
      untrack(() => (canvas.selectedRoute = null));
    }
  });

  let relationshipMenu = $state<{ relationshipId: Id; x: number; y: number } | null>(null);

  canvas.callbacks.openRelationshipMenu = (relationshipId, clientX, clientY) => {
    const bounds = container!.getBoundingClientRect();
    relationshipMenu = { relationshipId, x: clientX - bounds.left, y: clientY - bounds.top };
  };

  /** A canvas point on screen, in pixels inside the canvas. */
  function toScreen(point: { x: number; y: number }): { x: number; y: number } {
    return {
      x: point.x * flowViewport.zoom + flowViewport.x,
      y: point.y * flowViewport.zoom + flowViewport.y,
    };
  }

  function screenRect(entry: { x: number; y: number; w: number; h: number }): ScreenRect {
    const topLeft = toScreen(entry);
    return {
      x: topLeft.x,
      y: topLeft.y,
      width: entry.w * flowViewport.zoom,
      height: entry.h * flowViewport.zoom,
    };
  }

  const selectedRoute = $derived(
    canvas.selectedRoute?.relationshipId === selection.selectedRelationshipId
      ? canvas.selectedRoute
      : null,
  );

  /**
   * Where the popup goes (RL-03.2): chosen when a line is selected, after its bend moves and on
   * zoom, not while panning; expanding keeps it unless all the options would not fit there.
   */
  let popupPlacement = $state.raw<PopupPlacement | null>(null);

  function placePopup() {
    const route = selectedRoute;
    const relationship = selectedRelationship;
    if (!route || !relationship) {
      popupPlacement = null;
      return;
    }
    const endTableIds = new Set([relationship.from.table_id, relationship.to.table_id]);
    const zoom = flowViewport.zoom;
    const viewLeft = -flowViewport.x / zoom;
    const viewTop = -flowViewport.y / zoom;
    const tablesInView = index.tables.filter(
      (entry) =>
        entry.x <= viewLeft + viewSize.width / zoom &&
        entry.x + entry.w >= viewLeft &&
        entry.y <= viewTop + viewSize.height / zoom &&
        entry.y + entry.h >= viewTop,
    );
    popupPlacement = choosePopupPlacement({
      point: toScreen(route.middle),
      endTables: tablesInView.filter((entry) => endTableIds.has(entry.id)).map(screenRect),
      otherTables: tablesInView.filter((entry) => !endTableIds.has(entry.id)).map(screenRect),
      linePoints: route.points.map(toScreen),
      view: viewSize,
      isExpanded: layout.isRelationshipPopupExpanded,
    });
  }

  $effect(() => {
    void selectedRoute?.relationshipId;
    void selectedRoute?.middle.x;
    void selectedRoute?.middle.y;
    void selectedRelationship?.id;
    void flowViewport.zoom;
    void viewSize;
    untrack(placePopup);
  });

  $effect(() => {
    const isExpanded = layout.isRelationshipPopupExpanded;
    untrack(() => {
      const route = selectedRoute;
      if (
        isExpanded &&
        route &&
        popupPlacement &&
        !fitsExpanded(toScreen(route.middle), popupPlacement, viewSize)
      ) {
        placePopup();
      }
    });
  });

  const popupLayout = $derived(
    selectedRoute && popupPlacement
      ? popupPosition(
          toScreen(selectedRoute.middle),
          popupPlacement,
          layout.isRelationshipPopupExpanded,
          viewSize,
        )
      : null,
  );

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
      viewSize = { width: element.clientWidth, height: element.clientHeight };
      requestViewportThrottled();
    });
    resizeObserver.observe(element);
    viewport.resize(element.clientWidth, element.clientHeight);
    viewSize = { width: element.clientWidth, height: element.clientHeight };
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
      lastRequest = null;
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
  class="diagram-canvas relative h-full w-full bg-canvas {cursorClass} {canvas.isConnecting
    ? 'is-connecting'
    : ''}"
  style="--canvas-zoom: {flowViewport.zoom};"
  data-detail={detail}
  data-testid="diagram-canvas"
>
  <SvelteFlow
    bind:nodes
    bind:edges
    bind:viewport={flowViewport}
    {nodeTypes}
    {edgeTypes}
    forceColorMode={mode.current}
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
    nodesConnectable={canDrawRelationships}
    isValidConnection={() => false}
    connectionLineType={ConnectionLineType.Straight}
    onconnectstart={handleConnectStart}
    onconnectend={handleConnectEnd}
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

  {#if selection.selectedRelationshipId && popupLayout}
    <RelationshipPopup
      {session}
      {index}
      relationshipId={selection.selectedRelationshipId}
      left={popupLayout.left}
      top={popupLayout.top}
      bottom={popupLayout.bottom}
      growsUpward={popupLayout.growsUpward}
      hasBend={selectedRelationship?.bend !== null}
    />
  {/if}

  {#if relationshipMenu}
    {#key relationshipMenu}
      <RelationshipContextMenu
        relationshipId={relationshipMenu.relationshipId}
        x={relationshipMenu.x}
        y={relationshipMenu.y}
        onClose={() => (relationshipMenu = null)}
      />
    {/key}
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
  /* Svelte Flow's own colors follow the app's theme, not the system's (TH-01.3): its
     defaults use light-dark() with the color scheme it is given, and its background layer
     paints over ours, so both take our tokens. */
  .diagram-canvas :global(.svelte-flow) {
    background: transparent;
    --xy-background-color: var(--canvas);
    --xy-background-pattern-color: var(--grid-dot);
  }
  .diagram-canvas :global(.svelte-flow__background) {
    background-color: var(--canvas);
  }
  /* Connection dots (CV-19.1): Svelte Flow's handles drawn as the design preview's round dots
     with a ring in the card color, 10px on screen at every zoom (the canvas sets --canvas-zoom),
     with a wider invisible area to grab. Shown by the table node's classes. */
  .diagram-canvas :global(.svelte-flow__handle.column-dot) {
    width: calc(10px / var(--canvas-zoom, 1));
    height: calc(10px / var(--canvas-zoom, 1));
    min-width: 0;
    min-height: 0;
    border: calc(2px / var(--canvas-zoom, 1)) solid var(--card);
    border-radius: 9999px;
    background: var(--blueprint);
    cursor: crosshair;
  }
  .diagram-canvas :global(.svelte-flow__handle.column-dot::before) {
    position: absolute;
    inset: -60%;
    content: "";
  }
  .diagram-canvas :global(.svelte-flow__handle.column-dot:hover) {
    scale: 1.25;
  }
  /* The table handles beside the header only anchor lines; they are never shown (CV-19.1). */
  .diagram-canvas :global(.svelte-flow__handle.table-anchor) {
    visibility: hidden;
  }
  /* The row under the pointer while drawing is the drop target, as in the design preview. */
  .diagram-canvas.is-connecting :global([data-column-row]:hover) {
    background: var(--blueprint-soft);
    outline: 2px solid var(--blueprint);
    outline-offset: -2px;
  }
  .diagram-canvas :global(.svelte-flow__connection-path) {
    stroke: var(--blueprint);
    stroke-width: 2;
    stroke-dasharray: 6 5;
  }
  /* Lines take the design preview's colors (CV-19): muted at 70%, blue when highlighted. */
  .diagram-canvas :global(.relationship-edge) {
    color: color-mix(in oklab, var(--muted-foreground) 70%, transparent);
  }
  .diagram-canvas :global(.relationship-edge.is-highlighted) {
    color: var(--blueprint);
  }
  .diagram-canvas :global(.relationship-hit-area) {
    stroke: transparent;
    stroke-width: 14;
    pointer-events: stroke;
    cursor: pointer;
  }
  .diagram-canvas :global(.relationship-edge.is-selected .relationship-hit-area) {
    cursor: move;
  }
  .diagram-canvas :global(.relationship-line) {
    stroke: currentColor;
    stroke-width: 1.5;
    pointer-events: none;
  }
  .diagram-canvas :global(.relationship-edge.is-highlighted .relationship-line) {
    stroke-width: 2;
  }
  .diagram-canvas :global(.relationship-label) {
    fill: currentColor;
    pointer-events: none;
    font:
      600 11px ui-monospace,
      monospace;
  }
  .diagram-canvas :global(.relationship-marker) {
    stroke: currentColor;
    stroke-width: 1.5;
    pointer-events: none;
  }
  .diagram-canvas :global(.relationship-optional-mark) {
    stroke: currentColor;
    stroke-width: 1.5;
    fill: var(--canvas);
    pointer-events: none;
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
