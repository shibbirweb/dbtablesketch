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
    ConnectionLineType,
    ConnectionMode,
    SvelteFlow,
    useSvelteFlow,
    ViewportPortal,
    type NodeTargetEventWithPointer,
    type OnConnectStartParams,
    type Viewport,
  } from "@xyflow/svelte";
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import { devicePixelRatio } from "svelte/reactivity/window";

  import { mode } from "@dbtablesketch/ui/theme.js";

  import { useClipboardActions } from "#lib/commands/clipboard-actions.svelte.ts";
  import { useCommandRegistry, type CommandId } from "#lib/commands/command-registry.ts";
  import { useRelationshipActions } from "#lib/commands/relationship-actions.svelte.ts";
  import { useNoteAndGroupActions } from "#lib/commands/note-and-group-actions.ts";
  import { isTyping } from "#lib/commands/shortcuts.ts";
  import { useTableActions } from "#lib/commands/table-actions.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { CoreSession } from "#lib/state/core-session.svelte.ts";
  import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { afterFrame } from "#lib/state/after-frame.ts";
  import { measured } from "#lib/state/measured.ts";
  import type { RenderCache } from "#lib/state/render-cache.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { useTableSearch } from "#lib/state/table-search.svelte.ts";
  import {
    clampZoom,
    maximumZoom,
    minimumZoom,
    useViewportState,
  } from "#lib/state/viewport-state.svelte.ts";

  import {
    guidedPosition,
    guideReachPixels,
    type AlignmentGuide,
  } from "#lib/features/canvas-ui/alignment-guides.ts";
  import CanvasContextMenuView, {
    type ContextMenuActions,
    type ContextMenuKind,
    type ContextMenuState,
  } from "#lib/features/canvas-ui/canvas-context-menu-view.svelte";
  import { lassoBox, tablesInLasso } from "#lib/features/canvas-ui/lasso.ts";
  import DotGrid from "#lib/features/canvas-ui/dot-grid.svelte";
  import { handleCanvasKeyboard } from "./canvas-keyboard.ts";
  import PresentationLayer from "#lib/features/canvas-ui/presentation/presentation-layer.svelte";
  import PresentationTextField from "#lib/features/canvas-ui/presentation/presentation-text-field.svelte";
  import type {
    DrawingStroke,
    TextDraft,
  } from "#lib/features/canvas-ui/presentation/presentation-drawing.svelte.ts";
  import { EdgeScroller, type ScreenPointer } from "#lib/features/canvas-ui/edge-scroll.ts";
  import SelectionOverlays from "#lib/features/canvas-ui/selection-overlays.svelte";
  import LineHoverTooltip from "#lib/features/canvas-ui/line-hover-tooltip.svelte";
  import { shownNameOf } from "#lib/features/canvas-ui/name-with-schema.ts";
  import { lineHoverText } from "#lib/features/canvas-ui/line-hover.ts";
  import { groupColorChoices } from "#lib/features/canvas-ui/group-colors.ts";
  import {
    noteColorNames,
    resizedNoteBounds,
    type NoteColorName,
    type NoteResizeHandle,
  } from "#lib/features/canvas-ui/note-styles.ts";
  import {
    tableContentWidth,
    tableMinimumWidthFor,
  } from "#lib/features/canvas-ui/table-card/table-width.ts";

  import {
    countTablesInView,
    detailForZoom,
    gridOffsetOnScreen,
    gridShiftWithinCell,
    isRectanglesDrawing,
    rectanglesDrawingBelowZoom,
    restingDotsUnpaintedBelowZoom,
    snapStep,
  } from "./canvas-geometry.ts";
  import { useCanvasState } from "./canvas-state.svelte.ts";
  import RelationshipEdgeView from "./edges/relationship-edge.svelte";
  import {
    areTouching,
    drawingOrder,
    firstStepSize,
    nextStepSize,
    rectangleAround,
  } from "./drawing-steps.ts";
  import {
    mostTablesOfSmallView,
    buildFlowElements,
    drawnBoxOf,
    groupRegionFor,
    updateSelection,
    type BuildContext,
    type BuiltElements,
    type CanvasNode,
    type GroupNodeData,
    type GroupSource,
    type PlainLine,
    type RelationshipEdge,
  } from "./flow-elements.ts";
  import GroupRegionNode from "./nodes/group-region-node.svelte";
  import StickyNoteNode from "./nodes/sticky-note-node.svelte";
  import TableCollapsedNode from "./nodes/table-collapsed-node.svelte";
  import TableCompactNode from "./nodes/table-compact-node.svelte";
  import TableNodeView from "./nodes/table-node.svelte";
  import PlainLinesLayer from "./plain-lines-layer.svelte";
  import { areLinked, type LinkEnd } from "./relationship-kinds.ts";
  import RelationshipPopup from "./relationship-popup.svelte";
  import { storedRouteOf } from "./relationship-route.ts";
  import {
    choosePopupPlacement,
    fitsExpanded,
    popupPosition,
    type PopupPlacement,
    type ScreenRect,
  } from "./relationship-popup-placement.ts";
  import { widthTableOf } from "./table-card-values.ts";
  import { tableColors, tableColorStyle } from "./table-colors.ts";
  import TableRectanglesLayer from "./table-rectangles-layer.svelte";
  import type { RectangleLine } from "./table-rectangles.ts";

  type Props = {
    session: CoreSession;
    index: DiagramIndex;
    renderCache: RenderCache;
    /** Changes when another document is opened and its light index has loaded. */
    documentVersion: number;
    /** Levels of detail and rectangles when zoomed out, from Preferences (CV-25). */
    isOptimizedViewOn: boolean;
  };

  let { session, index, renderCache, documentVersion, isOptimizedViewOn }: Props = $props();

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
  /** Zooms that differ by less are the same one, calculated twice. */
  const zoomRoundingError = 0.0001;

  const flow = useSvelteFlow();
  const canvas = useCanvasState();
  const layout = useLayoutState();
  const selection = useSelectionState();
  const tableSearch = useTableSearch();
  const viewport = useViewportState();
  const actions = useTableActions();
  const relationshipActions = useRelationshipActions();
  const clipboard = useClipboardActions();
  const notesAndGroups = useNoteAndGroupActions();
  const commands = useCommandRegistry();

  const tableNodeTypes = new Set(["table", "table-keys", "table-compact", "table-collapsed"]);
  function isTableNode(node: CanvasNode): boolean {
    return tableNodeTypes.has(node.type ?? "");
  }

  let container = $state<HTMLDivElement | null>(null);
  let nodes = $state.raw<CanvasNode[]>([]);
  let edges = $state.raw<RelationshipEdge[]>([]);
  /** The lines drawn on the plain lines layer, not as edges (PF-01.4). */
  let plainLines = $state.raw<PlainLine[]>([]);
  let flowViewport = $state<Viewport>({ x: 0, y: 0, zoom: 1 });
  /** Rounded, so a glide at one zoom changes no style: each change restyles the whole canvas. */
  const styledZoom = $derived(Number(flowViewport.zoom.toFixed(4)));
  let isSpaceHeld = $state(false);
  let isReady = $state(false);
  let reusableNodes: BuiltElements["reusableNodes"] = new Map();
  let reusableEdges: BuiltElements["reusableEdges"] = new Map();
  let reusablePlainLines: BuiltElements["reusablePlainLines"] = new Map();
  /** Positions and widths a gesture gave, kept until the core has them (Interaction rules). */
  // Not reactive on purpose: `localBoxesVersion` says when to rebuild.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const localBoxes = new Map<Id, { x: number; y: number; width?: number }>();
  let localBoxesVersion = $state(0);
  let drawGeneration = 0;
  /** Nodes are still being added, a step or a batch per frame. */
  let isFillingIn = false;
  /** What was drawn before a jump to a part it has nothing of; the core's next answer replaces it. */
  let leftObjects: RenderCache["objects"] | null = null;

  const detail = $derived<Detail>(detailForZoom(flowViewport.zoom, isOptimizedViewOn));
  const areTablesDraggable = $derived(
    canvas.isEditable && canvas.tool === "select" && !isSpaceHeld,
  );
  /** While presenting, every part of the canvas shows the tool's cursor, as in the preview. */
  const presentationCursor = $derived.by(() => {
    if (!layout.isPresenting) {
      return "";
    }
    const tool = layout.presentation.tool;
    if (tool === "pan") {
      return "is-presenting **:cursor-grab! cursor-grab!";
    }
    if (tool === "text") {
      return "is-presenting **:cursor-text! cursor-text!";
    }
    return tool === "laser"
      ? "is-presenting **:cursor-none! cursor-none!"
      : "is-presenting **:cursor-crosshair! cursor-crosshair!";
  });
  /** Drawing needs every column's connection point, so the full level only (Anchors). */
  const canDrawRelationships = $derived(areTablesDraggable && detail === "full");
  let viewSize = $state({ width: 0, height: 0 });

  // --- The rectangles drawing (PF-01.6, D11) ---

  /** The view as the rectangles layer draws it: Svelte Flow's viewport and the canvas's size. */
  const screenView = $derived({
    x: flowViewport.x,
    y: flowViewport.y,
    zoom: flowViewport.zoom,
    width: viewSize.width,
    height: viewSize.height,
  });
  /** The tables meeting the view, from the light index; one pass, no DOM. */
  const tablesInViewCount = $derived(countTablesInView(index.tables, screenView));
  /**
   * Below the cut-off with many tables in view the tables are rectangles on one canvas and
   * Svelte Flow holds no table nodes. Above the cut-off the tables are not counted at all.
   */
  const isDrawingRectangles = $derived(
    isOptimizedViewOn &&
      flowViewport.zoom < rectanglesDrawingBelowZoom &&
      isRectanglesDrawing(flowViewport.zoom, tablesInViewCount, isOptimizedViewOn),
  );
  /** The lines in the core's last answer, drawn as hairlines between table centres (D3). */
  const rectangleLines = $derived.by(() => {
    const lines: RectangleLine[] = [];
    for (const data of renderCache.objects.values()) {
      if (data.kind === "relationship") {
        lines.push({ fromTableId: data.from.table_id, toTableId: data.to.table_id });
      }
    }
    return lines;
  });

  $effect(() => {
    canvas.isDrawingRectangles = isDrawingRectangles;
  });

  let rectanglesLayer = $state<TableRectanglesLayer | null>(null);

  /** The table drawn under a pointer event while the tables are rectangles, or null. */
  function rectangleTableAt(event: MouseEvent): Id | null {
    if (!isDrawingRectangles || !rectanglesLayer) {
      return null;
    }
    return rectanglesLayer.tableAtClientPoint(event.clientX, event.clientY);
  }

  /** A rectangle was double-clicked: select its table and zoom to it, as Zoom to selection (D3). */
  function zoomToTable(tableId: Id): void {
    selection.select(tableId);
    commands.run("view.zoomToSelection");
  }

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
    if (!lastRequest || lastRequest.detail !== detailForZoom(view.zoom, isOptimizedViewOn)) {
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

  /** Whether a view shows nothing of the many tables the core's last answer covers. */
  function isFarFromDrawing(view: Viewport): boolean {
    return (
      isReady &&
      nodes.length > mostTablesOfSmallView &&
      lastRequest !== null &&
      localBoxes.size === 0 &&
      !areTouching(viewRectWithMargin(view, 0), lastRequest.rect)
    );
  }

  /** Counts the moves asked for, so a later one replaces a jump that is still on its way. */
  let moveCount = 0;

  /**
   * Jumps to a part the core's last answer has nothing of, after taking the drawing away: the
   * lines in quarters, then the tables in halves, a frame each, since removing a whole screen of them
   * is much work too (CM-03.6). It begins a frame later, when the Tables list has gone to the table. Kept, its far ends of lines would become full tables in the new view
   * and its long lines would cross it, all in the first frame.
   */
  function leaveAndJump(next: Viewport): void {
    const move = moveCount;
    drawGeneration += 1;
    leftObjects = renderCache.objects;
    // So the way back asks again too.
    lastRequest = null;
    isFillingIn = true;
    canvas.drawingProgress = null;
    const steps = [
      () => {
        edges = edges.filter((_edge, position) => position % 4 !== 0);
        plainLines = [];
      },
      () => (edges = edges.filter((_edge, position) => position % 3 !== 0)),
      () => (edges = edges.filter((_edge, position) => position % 2 !== 0)),
      () => (edges = []),
      () => (nodes = nodes.filter((_node, position) => position % 2 === 0)),
      () => (nodes = []),
      () => void flow.setViewport(next),
    ];
    const runStep = () => {
      if (move !== moveCount) {
        return;
      }
      steps.shift()!();
      if (steps.length > 0) {
        afterFrame(runStep);
      }
    };
    afterFrame(runStep);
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
    const level = detailForZoom(view.zoom, isOptimizedViewOn);
    lastRequest = { rect, detail: level };
    try {
      const render = await session.setViewport({ rect, zoom: view.zoom, detail: level });
      measured(`replace ${render.length}`, () => renderCache.replace(render, rect, level));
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
    canvas.zoom = view.zoom;
    // Until the opened document's view is restored, this is Svelte Flow's first view (0, 0 at
    // 100%). Saving it would overwrite the diagram's saved view while a large diagram's index is
    // still loading, and the restore would then read it back.
    if (!isReady) {
      return;
    }
    untrack(() => {
      viewport.update(view);
      requestViewportThrottled();
    });
  });

  // Turning Optimized view on or off asks the core for the new level at once (CV-25.3); the
  // rectangles follow `isDrawingRectangles` without a request.
  $effect(() => {
    void isOptimizedViewOn;
    untrack(() => {
      if (isReady) {
        requestViewportThrottled();
      }
    });
  });

  // --- Nodes and edges from the render cache (Performance rules) ---

  /** What the nodes and edges shown were last built from, apart from the selection. */
  type BuildSource = {
    objects: RenderCache["objects"];
    /** The light index, for every group's tables (GR-01). */
    indexEntries: DiagramIndex["entries"];
    level: Detail;
    relationshipStyle: typeof session.relationshipStyle;
    areCommentsShown: boolean;
    columnDisplay: typeof layout.columnDisplay;
    lineLabels: typeof layout.lineLabels;
    dialect: typeof session.dialect;
    localBoxesVersion: number;
    /** While the tables are rectangles (PF-01.6), only groups and notes are built. */
    isDrawingRectangles: boolean;
  };
  let builtFrom: BuildSource | null = null;
  let buildContext: BuildContext | null = null;

  function isSameSource(first: BuildSource, second: BuildSource): boolean {
    return (
      first.objects === second.objects &&
      first.indexEntries === second.indexEntries &&
      first.level === second.level &&
      first.relationshipStyle === second.relationshipStyle &&
      first.areCommentsShown === second.areCommentsShown &&
      first.columnDisplay === second.columnDisplay &&
      first.lineLabels === second.lineLabels &&
      first.dialect === second.dialect &&
      first.localBoxesVersion === second.localBoxesVersion &&
      first.isDrawingRectangles === second.isDrawingRectangles
    );
  }

  $effect(() => {
    const source: BuildSource = {
      objects: renderCache.objects,
      indexEntries: index.entries,
      level: renderCache.detail,
      relationshipStyle: session.relationshipStyle,
      areCommentsShown: layout.areCommentsShown,
      columnDisplay: layout.columnDisplay,
      lineLabels: layout.lineLabels,
      dialect: session.dialect,
      localBoxesVersion,
      isDrawingRectangles,
    };
    const selectedIds = selection.selectedIdSet;
    const selectedRelationshipId = selection.selectedRelationshipId;
    untrack(() => {
      if (leftObjects === source.objects) {
        return;
      }
      leftObjects = null;
      // A change of selection alone builds again only the tables it changed and their lines,
      // and swaps them in where they are shown (PF-01.5), unless a large view is still filling in.
      if (buildContext && builtFrom && isSameSource(builtFrom, source) && !isFillingIn) {
        const update = updateSelection(
          { reusableNodes, reusableEdges, reusablePlainLines, context: buildContext },
          { selectedIds, selectedRelationshipId },
        );
        buildContext = update.context;
        nodes = withReplaced(nodes, update.nodes);
        // A line a selection highlights leaves the plain lines layer for an edge, and back.
        edges = withChanged(edges, update.edges, update.removedEdgeIds);
        plainLines = withChanged(plainLines, update.plainLines, update.removedPlainLineIds);
        return;
      }
      // While the tables are rectangles, Svelte Flow holds no table nodes and no lines
      // (PF-01.6); the next build after the switch makes them again, in batches.
      const shownObjects = source.isDrawingRectangles
        ? [...source.objects.values()].filter(
            (data) => data.kind === "group" || data.kind === "note",
          )
        : source.objects.values();
      const built = measured("buildFlowElements", () =>
        buildFlowElements(shownObjects, {
          detail: source.level,
          selectedIds,
          selectedRelationshipId,
          relationshipStyle: source.relationshipStyle,
          areCommentsShown: source.areCommentsShown,
          columnDisplay: source.columnDisplay,
          lineLabels: source.lineLabels,
          dialect: source.dialect,
          tableChanges: canvas.changeMarks?.table,
          groups: groupSources(),
          rect: renderCache.rect,
          localBoxes,
          previousNodes: reusableNodes,
          previousEdges: reusableEdges,
          previousPlainLines: reusablePlainLines,
        }),
      );
      reusableNodes = built.reusableNodes;
      reusableEdges = built.reusableEdges;
      reusablePlainLines = built.reusablePlainLines;
      builtFrom = source;
      buildContext = built.context;
      measured(`showInBatches ${built.nodes.length} ${built.edges.length}`, () =>
        showInBatches(built.nodes, built.edges, built.plainLines),
      );
    });
  });

  /** Every group with its tables, from the light index (GR-01). */
  function groupSources(): GroupSource[] {
    return index.groups.map((group) => ({
      group,
      tables: index.tablesOf(group.id),
      // A removed group whose tables are all in other groups now has only its old place left.
      ...(canvas.changeOf("group", group.id) === "removed" && group.w > 0
        ? { emptyRegion: group }
        : {}),
    }));
  }

  /**
   * Redraws these groups' regions around their tables as they are now, during a drag (GR-01), so
   * a region follows its tables as the design preview's does; the core keeps no group box.
   */
  function showGroupRegions(groupIds: Iterable<Id>): void {
    const context = buildContext;
    if (!context) {
      return;
    }
    for (const groupId of groupIds) {
      const groupNode = flow.getNode(groupId);
      const region = groupRegionFor(index.tablesOf(groupId), (tableId, entry) =>
        drawnBoxOf(context, tableId, entry),
      );
      if (!groupNode || groupNode.type !== "group-region" || !region) {
        continue;
      }
      flow.updateNode(groupId, {
        position: { x: region.x, y: region.y },
        width: region.w,
        height: region.h,
        measured: { width: region.w, height: region.h },
        data: { ...(groupNode.data as GroupNodeData), width: region.w },
      });
    }
  }

  /** The groups of the tables a drag moves. */
  function groupsOf(nodeIds: Iterable<Id>): Set<Id> {
    // A plain set for this one call.
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const groupIds = new Set<Id>();
    for (const nodeId of nodeIds) {
      const groupId = index.get(nodeId)?.group_id;
      if (groupId) {
        groupIds.add(groupId);
      }
    }
    return groupIds;
  }

  /** Each shown list's places by id, made once per list. */
  const shownPositions = new WeakMap<readonly { id: string }[], Map<string, number>>();

  /** The list with these elements put in place of the ones with their ids, in the same order. */
  function withReplaced<Element extends { id: string }>(
    list: Element[],
    replacements: readonly Element[],
  ): Element[] {
    if (replacements.length === 0) {
      return list;
    }
    let positions = shownPositions.get(list);
    if (!positions) {
      positions = new Map(list.map((element, position) => [element.id, position]));
    }
    const replaced = list.slice();
    for (const element of replacements) {
      const position = positions.get(element.id);
      if (position !== undefined) {
        replaced[position] = element;
      }
    }
    shownPositions.set(replaced, positions);
    return replaced;
  }

  /**
   * The list with these elements put in place of the ones with their ids, new ones last, and the
   * removed ones taken out.
   */
  function withChanged<Element extends { id: string }>(
    list: Element[],
    changes: readonly Element[],
    removedIds: ReadonlySet<string>,
  ): Element[] {
    if (removedIds.size === 0) {
      let positions = shownPositions.get(list);
      if (!positions) {
        positions = new Map(list.map((element, position) => [element.id, position]));
        shownPositions.set(list, positions);
      }
      const shown = positions;
      if (changes.every((element) => shown.has(element.id))) {
        return withReplaced(list, changes);
      }
    }
    // A plain map for this one call.
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const changedById = new Map(changes.map((element) => [element.id, element]));
    const kept = list
      .filter((element) => !removedIds.has(element.id))
      .map((element) => {
        const changed = changedById.get(element.id);
        changedById.delete(element.id);
        return changed ?? element;
      });
    return [...kept, ...changedById.values()];
  }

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
   * Hands the nodes to Svelte Flow. When many are new in view (opening a big diagram zoomed out),
   * they are added a batch per frame so the page keeps responding, with a progress note (CV-16).
   * Fewer new ones in view (a jump to a table far away) come in smaller steps without a note, so no
   * frame draws a whole screen of tables (CM-03.6).
   */
  function showInBatches(
    builtNodes: CanvasNode[],
    builtEdges: RelationshipEdge[],
    builtPlainLines: PlainLine[],
  ): void {
    const generation = ++drawGeneration;
    const allEdges = inStableOrder(builtEdges, edges);
    const allPlainLines = inStableOrder(builtPlainLines, plainLines);
    const shownPositions = new Map(nodes.map((node, position) => [node.id, position]));
    // A node a drag holds (a table or note Svelte Flow drags, a group's tables, a resized box)
    // stays while edge scrolling takes the view past what the core sent around its saved place
    // (CV-01.4), as on the design preview, until the drop saves where it is.
    // Past that place the core sends the table only as a stub (for a line into the view), which
    // would swap the dragged card for a name-only box, so the shown card stays then too.
    const isHeld = (node: CanvasNode) => node.dragging === true || localBoxes.has(node.id);
    const shownById = new Map(nodes.map((node) => [node.id, node]));
    const fromBuild = builtNodes.map((built) => {
      const shown = shownById.get(built.id);
      const isStub = (built.data as { table?: { stub?: boolean } }).table?.stub === true;
      return shown && isStub && isHeld(shown) ? shown : built;
    });
    const builtIds = new Set(builtNodes.map((node) => node.id));
    const held = nodes.filter((node) => !builtIds.has(node.id) && isHeld(node));
    const kept = [...fromBuild.filter((node) => shownPositions.has(node.id)), ...held].sort(
      (first, second) => shownPositions.get(first.id)! - shownPositions.get(second.id)!,
    );
    const added = fromBuild.filter((node) => !shownPositions.has(node.id));
    const allNodes = [...kept, ...added];
    /** Shows the first of the new nodes with the lines whose tables are both there. */
    const showPart = (addedNodes: readonly CanvasNode[]) => {
      const partial = [...kept, ...addedNodes];
      const partialIds = new Set(partial.map((node) => node.id));
      nodes = partial;
      edges = allEdges.filter((edge) => partialIds.has(edge.source) && partialIds.has(edge.target));
      plainLines = allPlainLines.filter(
        (plainLine) =>
          partialIds.has(plainLine.relationship.from.table_id) &&
          partialIds.has(plainLine.relationship.to.table_id),
      );
    };
    const showAll = () => {
      // An answer that changed nothing on the canvas (a pan inside what is drawn already) leaves
      // Svelte Flow alone, so it does not walk every node and line again (PF-01.4).
      if (!isSameList(allNodes, nodes)) {
        nodes = allNodes;
      }
      if (!isSameList(allEdges, edges)) {
        edges = allEdges;
      }
      if (!isSameList(allPlainLines, plainLines)) {
        plainLines = allPlainLines;
      }
      isFillingIn = false;
      canvas.drawingProgress = null;
    };
    const view = viewport.viewRect();
    const area = rectangleAround(viewRectWithMargin(flow.getViewport(), 0), view);
    const { ordered, countInArea } = drawingOrder(added, area, view);
    // A pan by hand has nothing new in view yet: what it nears is added at once.
    // A small view is drawn at once.
    if (
      builtNodes.length <= mostTablesOfSmallView ||
      (added.length <= nodesPerBatch && countInArea <= firstStepSize)
    ) {
      showAll();
      return;
    }
    if (countInArea <= nodesPerBatch) {
      isFillingIn = true;
      canvas.drawingProgress = null;
      showPart([]);
      let shownCount = 0;
      let stepSize = firstStepSize;
      let steppedAt: number | null = null;
      // In a task apart from the frame's drawing, so that neither waits for the other.
      const drawStep = () => {
        if (generation !== drawGeneration) {
          return;
        }
        const time = performance.now();
        if (steppedAt !== null) {
          stepSize = nextStepSize(stepSize, time - steppedAt);
        }
        steppedAt = time;
        shownCount += stepSize;
        if (shownCount >= ordered.length) {
          showAll();
          return;
        }
        const waitingNodes = new Set(ordered.slice(shownCount));
        // In the order of the build, so nothing that is drawn moves in the page.
        measured(`step of ${stepSize}, ${shownCount} shown`, () =>
          showPart(added.filter((node) => !waitingNodes.has(node))),
        );
        afterFrame(drawStep);
      };
      afterFrame(drawStep);
      return;
    }
    isFillingIn = true;
    let drawn = 0;
    const drawBatch = () => {
      if (generation !== drawGeneration) {
        return;
      }
      drawn = Math.min(added.length, drawn + nodesPerBatch);
      showPart(added.slice(0, drawn));
      isFillingIn = drawn < added.length;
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

  // --- Scrolling at the view's edge, as in the design preview ---
  // Svelte Flow's own auto-pan is off: it speeds up the nearer the pointer is to the edge, while
  // the preview scrolls a fixed step a frame (`canvas-ui/edge-scroll.ts`). Every drag runs the
  // shared scroller instead: tables and notes, a group, a new line from a column dot, the lasso.

  const edgeScroller = new EdgeScroller({
    viewRectangle: () => container?.getBoundingClientRect() ?? null,
    scrollBy: (deltaX, deltaY) => {
      const view = flow.getViewport();
      return flow.setViewport({ x: view.x - deltaX, y: view.y - deltaY, zoom: view.zoom });
    },
  });
  let stopEdgeScrollTracking: (() => void) | null = null;

  /**
   * Scrolls the view while the drag that starts here is held near an edge, until `stop` is called;
   * `follow` applies the drag again at the pointer after each step.
   */
  function scrollAtEdgeDuring(
    pointer: ScreenPointer | null,
    follow: (pointer: ScreenPointer) => void,
  ): void {
    stopScrollAtEdge();
    const trackMove = (moveEvent: PointerEvent) => edgeScroller.track(moveEvent, follow);
    window.addEventListener("pointermove", trackMove, true);
    stopEdgeScrollTracking = () => window.removeEventListener("pointermove", trackMove, true);
    if (pointer) {
      edgeScroller.track(pointer, follow);
    }
  }

  function stopScrollAtEdge(): void {
    stopEdgeScrollTracking?.();
    stopEdgeScrollTracking = null;
    edgeScroller.stop();
  }

  /**
   * Svelte Flow's table, note and new-line drags keep their state to themselves and follow mouse
   * moves on the document: the same move again, after the view scrolled, moves them on with it.
   */
  function replayMouseMove(pointer: ScreenPointer): void {
    document.dispatchEvent(
      new MouseEvent("mousemove", {
        clientX: pointer.clientX,
        clientY: pointer.clientY,
        buttons: 1,
        bubbles: true,
        cancelable: true,
        view: window,
      }),
    );
  }

  // Snap guides (CV-14.3): while one table is dragged, an edge or center within 6 px on screen
  // of another table's lines up with it, with a dashed guide, before the grid snap.
  let alignmentGuides = $state.raw<AlignmentGuide[]>([]);
  /** The dragged table's start and the pointer's start, in diagram units, for the guides. */
  let singleDrag: {
    id: Id;
    start: { x: number; y: number };
    pointer: { x: number; y: number };
  } | null = null;

  function pointerOf(event: MouseEvent | TouchEvent): { clientX: number; clientY: number } | null {
    return "touches" in event ? (event.touches[0] ?? event.changedTouches[0] ?? null) : event;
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
    const pointer = pointerOf(event);
    scrollAtEdgeDuring(pointer, replayMouseMove);
    const onlyTable = draggedNodes.length === 1 ? draggedNodes[0] : undefined;
    singleDrag =
      onlyTable && pointer && isTableNode(onlyTable)
        ? {
            id: onlyTable.id,
            start: { ...onlyTable.position },
            pointer: flow.screenToFlowPosition(
              { x: pointer.clientX, y: pointer.clientY },
              { snapToGrid: false },
            ),
          }
        : null;
  };

  /** Lines the one dragged table up with a near table (CV-14.3); several move on the grid. */
  function guideSingleDrag(event: MouseEvent | TouchEvent, node: CanvasNode): void {
    const drag = singleDrag;
    const pointer = pointerOf(event);
    if (!drag || drag.id !== node.id || !pointer) {
      return;
    }
    const now = flow.screenToFlowPosition(
      { x: pointer.clientX, y: pointer.clientY },
      { snapToGrid: false },
    );
    const raw = {
      x: drag.start.x + now.x - drag.pointer.x,
      y: drag.start.y + now.y - drag.pointer.y,
    };
    const entry = index.get(node.id);
    const guided = guidedPosition(
      {
        id: node.id,
        x: raw.x,
        y: raw.y,
        width: node.width ?? entry?.w ?? 0,
        height: node.height ?? entry?.h ?? 0,
      },
      index.tables.map((other) => ({
        id: other.id,
        x: other.x,
        y: other.y,
        width: other.w,
        height: other.h,
      })),
      raw.x,
      raw.y,
      guideReachPixels / flowViewport.zoom,
      (value) => layout.snap(value),
    );
    alignmentGuides = guided.guides;
    if (guided.x !== node.position.x || guided.y !== node.position.y) {
      flow.updateNode(node.id, { position: { x: guided.x, y: guided.y } });
      localBoxes.set(node.id, { ...localBoxes.get(node.id), x: guided.x, y: guided.y });
    }
  }

  const handleDrag: NodeTargetEventWithPointer<MouseEvent | TouchEvent, CanvasNode> = ({
    nodes: draggedNodes,
    targetNode,
    event,
  }) => {
    rememberDraggedBoxes(draggedNodes);
    if (targetNode && draggedNodes.length === 1) {
      guideSingleDrag(event, targetNode);
    }
    showGroupRegions(groupsOf(draggedNodes.map((node) => node.id)));
  };

  /** One `layout.move` when the drag ends; if the core refuses, the tables move back. */
  const handleDragStop: NodeTargetEventWithPointer<MouseEvent | TouchEvent, CanvasNode> = async ({
    nodes: draggedNodes,
  }) => {
    stopScrollAtEdge();
    alignmentGuides = [];
    const guidedDrag = singleDrag;
    singleDrag = null;
    if (!guidedDrag) {
      rememberDraggedBoxes(draggedNodes);
    }
    const moves = draggedNodes
      .filter((node) => node.type !== "group-region")
      .map((node) => {
        const internal = flow.getInternalNode(node.id);
        const guided = guidedDrag?.id === node.id ? localBoxes.get(node.id) : undefined;
        const position = guided ?? internal?.internals.positionAbsolute ?? node.position;
        return { id: node.id, x: position.x, y: position.y };
      })
      .filter((move) => {
        const entry = index.get(move.id);
        return !entry || Math.round(move.x) !== entry.x || Math.round(move.y) !== entry.y;
      });
    const [noteMove] = moves;
    const isMoved =
      noteMove && draggedNodes.every((node) => node.type === "sticky-note")
        ? await notesAndGroups.moveNote(noteMove.id, noteMove)
        : await actions.moveTables(moves, messages.tableEditing.labels.dragged(moves.length));
    for (const node of draggedNodes) {
      localBoxes.delete(node.id);
    }
    if (!isMoved) {
      reusableNodes = new Map();
    }
    localBoxesVersion += 1;
  };

  /** A resize gesture moved (TB-11.3): Svelte Flow draws the new box until it ends. */
  function showTableBox(tableId: Id, x: number, width: number): void {
    const internal = flow.getInternalNode(tableId);
    const y = internal?.internals.positionAbsolute.y ?? index.get(tableId)?.y ?? 0;
    localBoxes.set(tableId, { x, y, width });
    // The measured size too, which Svelte Flow reads to skip nodes out of view: a table widened
    // while edge scrolling takes its left part off screen stays drawn (CV-01.4).
    const height = internal?.measured.height ?? flow.getNode(tableId)?.height ?? 0;
    flow.updateNode(tableId, { position: { x, y }, width, measured: { width, height } });
  }

  /** One `layout.resize` (and move) when the resize ends; the box stays until the core has it. */
  async function resizeTable(tableId: Id, x: number, width: number): Promise<void> {
    const entry = index.get(tableId);
    localBoxes.set(tableId, { x, y: entry?.y ?? 0, width });
    const isResized = await actions.resizeTable(tableId, x, width);
    localBoxes.delete(tableId);
    if (!isResized) {
      reusableNodes = new Map();
    }
    localBoxesVersion += 1;
  }

  /** Double-clicking a corner fits the width to the widest row (TB-11.4). */
  function fitTableWidth(tableId: Id): void {
    const table = tableRenderOf(tableId);
    if (table) {
      void actions.fitTableWidth(tableId, tableContentWidth(widthTableOf(table)));
    }
  }

  /** Alt+ArrowLeft and Alt+ArrowRight (TH-04.1, D8): one step narrower or wider. */
  function stepTableWidth(tableId: Id, deltaWidth: number): void {
    const table = tableRenderOf(tableId);
    if (table) {
      void actions.stepTableWidth(tableId, deltaWidth, tableMinimumWidthFor(table));
    }
  }

  canvas.callbacks.showTableBox = showTableBox;
  canvas.callbacks.resizeTable = resizeTable;
  canvas.callbacks.fitTableWidth = fitTableWidth;
  canvas.callbacks.stepTableWidth = stepTableWidth;

  // --- Groups and notes: moving a group, selecting and resizing a note (GR-03.1, SN-04) ---

  /** A drag starts once the pointer moves this far on screen, as in the design preview. */
  const dragThresholdPixels = 3;

  /** Whether a press pans instead of selecting (the pan tool, Space held), as in the preview. */
  function isPanPress(): boolean {
    return isSpaceHeld || canvas.tool === "pan";
  }

  /**
   * Follows one pointer until it is released: `onMove` on every move, `onEnd` once at the end
   * (also when the browser cancels the pointer).
   */
  function trackPointer(
    event: PointerEvent,
    onMove: (moveEvent: PointerEvent) => void,
    onEnd: () => void = () => {},
  ): void {
    const pointerId = event.pointerId;
    const move = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId === pointerId) {
        onMove(moveEvent);
      }
    };
    const finish = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== pointerId) {
        return;
      }
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      if (container?.hasPointerCapture(pointerId)) {
        container.releasePointerCapture(pointerId);
      }
      onEnd();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  /** Pans the view with the pointer, for a press on a group header with the pan tool. */
  function panWithPointer(event: PointerEvent): void {
    const start = { x: event.clientX, y: event.clientY };
    const view = flow.getViewport();
    trackPointer(event, (moveEvent) => {
      void flow.setViewport({
        x: view.x + moveEvent.clientX - start.x,
        y: view.y + moveEvent.clientY - start.y,
        zoom: view.zoom,
      });
    });
  }

  function flowPointOf(pointer: ScreenPointer): { x: number; y: number } {
    return flow.screenToFlowPosition(
      { x: pointer.clientX, y: pointer.clientY },
      { snapToGrid: false },
    );
  }

  /**
   * A press on a group's header (GR-03.1), as in the design preview: selects the group (and shows
   * the Inspector when the left panel is open); once the pointer moves, every table in the group
   * follows it on the grid, and the release moves them as one undo step. The pointer is captured
   * only once the drag starts, so a double-click still renames the group.
   */
  function startGroupMove(event: PointerEvent, groupId: Id): void {
    if (event.button === 2) {
      // A right-click opens the context menu and starts no drag.
      return;
    }
    event.stopPropagation();
    if (isPanPress()) {
      panWithPointer(event);
      return;
    }
    if (event.button !== 0) {
      return;
    }
    selection.select(groupId);
    if (layout.isLeftPanelOpen) {
      layout.setLeftPanelTab("inspector");
    }
    if (!canvas.isEditable) {
      return;
    }
    // A locked table stays where it is while its group moves (TB-14.1, as in the preview).
    const starts = new Map(
      index
        .tablesOf(groupId)
        .filter((table) => !table.locked)
        .map((table) => [table.id, { x: table.x, y: table.y }]),
    );
    const screenStart = { x: event.clientX, y: event.clientY };
    const pointerStart = flowPointOf(event);
    const pointerId = event.pointerId;
    let hasMoved = false;
    /** The group's tables follow the pointer, measured in diagram units, so also after a scroll. */
    const moveGroupTo = (pointer: ScreenPointer) => {
      const pointerNow = flowPointOf(pointer);
      const deltaX = pointerNow.x - pointerStart.x;
      const deltaY = pointerNow.y - pointerStart.y;
      for (const [tableId, start] of starts) {
        const position = { x: layout.snap(start.x + deltaX), y: layout.snap(start.y + deltaY) };
        localBoxes.set(tableId, { ...localBoxes.get(tableId), ...position });
        if (flow.getNode(tableId)) {
          flow.updateNode(tableId, { position });
        }
      }
      showGroupRegions([groupId]);
    };
    trackPointer(
      event,
      (moveEvent) => {
        if (
          !hasMoved &&
          Math.hypot(moveEvent.clientX - screenStart.x, moveEvent.clientY - screenStart.y) <
            dragThresholdPixels
        ) {
          return;
        }
        if (!hasMoved) {
          hasMoved = true;
          container?.setPointerCapture(pointerId);
          scrollAtEdgeDuring(moveEvent, moveGroupTo);
          moveGroupTo(moveEvent);
          showLinesOfHeldTablesAsEdges(starts.keys());
          return;
        }
        moveGroupTo(moveEvent);
      },
      () => {
        stopScrollAtEdge();
        void finishGroupMove(starts, hasMoved);
      },
    );
  }

  /**
   * Lines to tables a gesture moves live (a group's tables, held in `localBoxes`) follow them as
   * edges, so the plain lines among them are built again as edges once, when the gesture starts.
   */
  function showLinesOfHeldTablesAsEdges(tableIds: Iterable<Id>): void {
    const context = buildContext;
    if (!context?.drawsPlainLines) {
      return;
    }
    for (const tableId of tableIds) {
      const relationshipIds = context.relationshipIdsByTable.get(tableId) ?? [];
      if (relationshipIds.some((relationshipId) => reusablePlainLines.has(relationshipId))) {
        localBoxesVersion += 1;
        return;
      }
    }
  }

  async function finishGroupMove(
    starts: ReadonlyMap<Id, { x: number; y: number }>,
    hasMoved: boolean,
  ): Promise<void> {
    if (!hasMoved) {
      return;
    }
    const moves = [...starts].flatMap(([tableId, start]) => {
      const box = localBoxes.get(tableId);
      return box && (box.x !== start.x || box.y !== start.y)
        ? [{ id: tableId, x: box.x, y: box.y }]
        : [];
    });
    const isMoved = await actions.moveTables(moves, messages.groupAndNoteLabels.groupMoved);
    for (const tableId of starts.keys()) {
      localBoxes.delete(tableId);
    }
    if (!isMoved) {
      reusableNodes = new Map();
    }
    localBoxesVersion += 1;
  }

  /** A press on a note selects it, as in the design preview; Svelte Flow drags it. */
  function selectNote(noteId: Id): void {
    if (!isPanPress()) {
      selection.select(noteId);
    }
  }

  /**
   * One of a selected note's handles (SN-04), as in the design preview: the dragged edges follow
   * the pointer on the grid, down to the smallest note, and the release saves the new box as one
   * undo step.
   */
  function startNoteResize(event: PointerEvent, noteId: Id, handle: NoteResizeHandle): void {
    event.stopPropagation();
    const node = flow.getNode(noteId);
    if (event.button !== 0 || !canvas.isEditable || !node) {
      return;
    }
    const startBounds = {
      x: node.position.x,
      y: node.position.y,
      width: node.width ?? 0,
      height: node.height ?? 0,
    };
    const screenStart = { x: event.clientX, y: event.clientY };
    const pointerStart = flowPointOf(event);
    container?.setPointerCapture(event.pointerId);
    let bounds = startBounds;
    let hasMoved = false;
    /** The dragged edges follow the pointer, in diagram units, so also after a scroll. */
    const resizeNoteTo = (pointer: ScreenPointer) => {
      const pointerNow = flowPointOf(pointer);
      bounds = resizedNoteBounds(
        startBounds,
        handle,
        pointerNow.x - pointerStart.x,
        pointerNow.y - pointerStart.y,
        (value) => layout.snap(value),
      );
      // Kept while held, so the note stays drawn when the view scrolls far (CV-01.4).
      localBoxes.set(noteId, { x: bounds.x, y: bounds.y, width: bounds.width });
      flow.updateNode(noteId, {
        position: { x: bounds.x, y: bounds.y },
        width: bounds.width,
        height: bounds.height,
        measured: { width: bounds.width, height: bounds.height },
      });
    };
    trackPointer(
      event,
      (moveEvent) => {
        if (
          !hasMoved &&
          Math.hypot(moveEvent.clientX - screenStart.x, moveEvent.clientY - screenStart.y) <
            dragThresholdPixels
        ) {
          return;
        }
        if (!hasMoved) {
          hasMoved = true;
          scrollAtEdgeDuring(moveEvent, resizeNoteTo);
        }
        resizeNoteTo(moveEvent);
      },
      () => {
        stopScrollAtEdge();
        if (hasMoved) {
          void finishNoteResize(noteId, bounds);
        }
      },
    );
  }

  async function finishNoteResize(
    noteId: Id,
    bounds: { x: number; y: number; width: number; height: number },
  ): Promise<void> {
    const isResized = await notesAndGroups.resizeNote(noteId, bounds);
    localBoxes.delete(noteId);
    if (!isResized) {
      reusableNodes = new Map();
      localBoxesVersion += 1;
    }
  }

  canvas.callbacks.startGroupMove = startGroupMove;
  canvas.callbacks.selectNote = selectNote;
  canvas.callbacks.startNoteResize = startNoteResize;
  canvas.callbacks.scrollAtEdgeDuring = scrollAtEdgeDuring;
  canvas.callbacks.stopScrollAtEdge = stopScrollAtEdge;
  canvas.callbacks.diagramPointAt = flowPointOf;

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
      label: `${shownNameOf(table)}.${column.name}`,
    };
  }

  let connectionSource: { tableId: Id; columnId: Id } | null = null;

  function handleConnectStart(event: MouseEvent | TouchEvent, params: OnConnectStartParams) {
    const columnId = params.handleId?.replace(/-(left|right)$/, "");
    connectionSource =
      params.nodeId && columnId && columnId !== "table"
        ? { tableId: params.nodeId, columnId }
        : null;
    canvas.isConnecting = connectionSource !== null;
    if (connectionSource) {
      scrollAtEdgeDuring(pointerOf(event), replayMouseMove);
    }
  }

  /** The drop: the column row under the pointer is the target; anywhere else makes nothing. */
  function handleConnectEnd(event: MouseEvent | TouchEvent) {
    stopScrollAtEdge();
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
  // the selected line's (RL-04), the hovered line's (RL-04.3) and every line of a selected table
  // (CV-09); so are the columns matching the Tables list search (NV-07.2).
  $effect(() => {
    const relationshipId = selection.selectedRelationshipId;
    const hoveredRelationshipId = canvas.hoveredRelationshipId;
    const selectedIds = selection.selectedIdSet;
    const objects = renderCache.objects;
    const searchMatchColumnIds = tableSearch.isSearching ? tableSearch.matchingColumnIds : null;
    untrack(() => {
      // A plain set built once and handed over whole; the state holds it raw.
      // eslint-disable-next-line svelte/prefer-svelte-reactivity
      const columnIds = new Set<Id>(searchMatchColumnIds ?? []);
      for (const data of objects.values()) {
        if (
          data.kind === "relationship" &&
          (data.id === relationshipId ||
            data.id === hoveredRelationshipId ||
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

  // The hovered line's tooltip (RL-04.3) names its ends from what is drawn. A column the render
  // data leaves out (a unique referenced column at the Keys only level) is looked up once.
  let lookedUpColumnNames = $state.raw<ReadonlyMap<Id, string>>(new Map());
  const hoveredLineText = $derived.by(() => {
    const relationshipId = canvas.hoveredRelationshipId;
    const relationship = relationshipId ? renderCache.objects.get(relationshipId) : undefined;
    if (relationship?.kind !== "relationship") {
      return null;
    }
    const tableOf = (tableId: Id) => {
      const table = renderCache.objects.get(tableId);
      return table?.kind === "table" ? table : undefined;
    };
    const fromTable = tableOf(relationship.from.table_id);
    const toTable = tableOf(relationship.to.table_id);
    const columnNameOf = (table: TableRender | undefined, columnId: Id) =>
      table?.columns.find((column) => column.id === columnId)?.name ??
      lookedUpColumnNames.get(columnId);
    const fromColumnName = columnNameOf(fromTable, relationship.from.column_id);
    const toColumnName = columnNameOf(toTable, relationship.to.column_id);
    if (fromColumnName === undefined || toColumnName === undefined) {
      untrack(() => void lookUpColumnNames(relationship.from.table_id, relationship.to.table_id));
    }
    return lineHoverText({
      kind: relationship.relationship_kind,
      fromTableName: shownNameOf(fromTable ?? index.get(relationship.from.table_id)),
      fromColumnName: fromColumnName ?? "",
      toTableName: shownNameOf(toTable ?? index.get(relationship.to.table_id)),
      toColumnName: toColumnName ?? "",
    });
  });

  async function lookUpColumnNames(...tableIds: Id[]) {
    const details = await Promise.all(
      tableIds.map((tableId) => session.objectDetail(tableId).catch(() => null)),
    );
    // A plain map built once and handed over whole; the state holds it raw.
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const names = new Map(lookedUpColumnNames);
    let hasNewName = false;
    for (const detail of details) {
      if (detail?.kind !== "table") {
        continue;
      }
      for (const column of detail.table.columns) {
        if (names.get(column.id) !== column.name) {
          names.set(column.id, column.name);
          hasNewName = true;
        }
      }
    }
    if (hasNewName) {
      lookedUpColumnNames = names;
    }
  }

  // Focus mode (CV-21), as in the design preview: with tables selected, every table not linked
  // to one of them is dimmed, and the lines to it. Every line of a table in view is in the render
  // cache (the far ends as stubs), so the links of the tables that can be seen are all here. A
  // search in the Tables list (NV-07.2) also dims every table that does not match it.
  $effect(() => {
    const isFocusModeOn = layout.isFocusModeOn;
    const selectedIds = selection.selectedIdSet;
    const objects = renderCache.objects;
    const tables = index.tables;
    const searchMatchTableIds = tableSearch.isSearching ? tableSearch.matchingTableIds : null;
    untrack(() => {
      // Plain sets, used once here.
      // eslint-disable-next-line svelte/prefer-svelte-reactivity
      const dimmedTableIds = new Set<Id>();
      if (searchMatchTableIds) {
        for (const table of tables) {
          if (!searchMatchTableIds.has(table.id)) {
            dimmedTableIds.add(table.id);
          }
        }
      }
      const selectedTableIds = tables
        .filter((table) => selectedIds.has(table.id))
        .map((table) => table.id);
      if (isFocusModeOn && selectedTableIds.length > 0) {
        // eslint-disable-next-line svelte/prefer-svelte-reactivity
        const keptTableIds = new Set<Id>(selectedTableIds);
        for (const data of objects.values()) {
          if (data.kind !== "relationship") {
            continue;
          }
          if (selectedIds.has(data.from.table_id)) {
            keptTableIds.add(data.to.table_id);
          }
          if (selectedIds.has(data.to.table_id)) {
            keptTableIds.add(data.from.table_id);
          }
        }
        for (const table of tables) {
          if (!keptTableIds.has(table.id)) {
            dimmedTableIds.add(table.id);
          }
        }
      }
      canvas.setDimmedTables(dimmedTableIds);
    });
  });

  $effect(() => {
    if (!selection.selectedRelationshipId) {
      untrack(() => (canvas.selectedRoute = null));
    }
  });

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
   * Tidy line (RL-12.5): the popup offers it for a hand-shaped line with more than 2 corners, the
   * line's menu for any hand-shaped line, as in the design preview. The selected line's edge
   * works out the route; the core gets it as one undo step.
   */
  const canTidySelectedLine = $derived(
    Boolean(selectedRelationship?.route) && (selectedRoute?.cornerCount ?? 0) > 2,
  );

  function tidyLine(relationshipId: Id) {
    const line = canvas.selectedRoute;
    if (line?.relationshipId !== relationshipId || !line.tidiedRoute) {
      return;
    }
    void relationshipActions.tidyLine(relationshipId, storedRouteOf(line.tidiedRoute()));
  }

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

  // --- The lasso (SE-01.2, SE-01.3) ---

  /** Shift-drag on empty canvas: the box, and the tables it touches, highlighted while drawn. */
  let lasso = $state.raw<{
    start: { x: number; y: number };
    end: { x: number; y: number };
    hasMoved: boolean;
  } | null>(null);
  const lassoRectangle = $derived(lasso?.hasMoved ? lassoBox(lasso.start, lasso.end) : null);

  /** How far the eraser reaches, in screen pixels, as in the design preview. */
  const eraserReachPixels = 8;

  /** The laser trail's clock: the time of the last fade step, for the layer's fading. */
  let laserClock = $state(0);
  let laserFrame = 0;
  /**
   * The text being typed with the Text tool: a new one at a point, or an existing one
   * (`strokeId`) being edited. Its field is drawn in the diagram layer, so it zooms too.
   */
  let textDraft = $state<TextDraft | null>(null);
  let textDraftField = $state<HTMLTextAreaElement | null>(null);

  async function openTextDraft(draft: TextDraft) {
    textDraft = draft;
    await tick();
    textDraftField?.focus();
    textDraftField?.select();
  }

  /** Enter, a press elsewhere or leaving the box saves the text (one drawing undo step). */
  function saveTextDraft() {
    const draft = textDraft;
    textDraft = null;
    if (draft) {
      layout.presentation.saveText(draft);
    }
  }

  /** Opens an existing text for editing; the Text tool becomes the tool, as in the preview. */
  function editTextStroke(stroke: DrawingStroke) {
    const [anchor] = stroke.points;
    layout.presentation.tool = "text";
    void openTextDraft({
      strokeId: stroke.id,
      point: anchor ?? { x: 0, y: 0 },
      text: stroke.text ?? "",
      size: stroke.width,
      color: stroke.color,
    });
  }

  $effect(() => {
    if (!layout.isPresenting) {
      textDraft = null;
    }
  });

  /** Keeps the laser's trail fading while it has points; no frames while it is empty. */
  function fadeLaserTrail() {
    cancelAnimationFrame(laserFrame);
    const step = () => {
      laserClock = performance.now();
      layout.presentation.fadeLaser(laserClock);
      laserFrame = layout.presentation.laserTrail.length > 0 ? requestAnimationFrame(step) : 0;
    };
    laserFrame = requestAnimationFrame(step);
  }

  /** The laser pointer follows the pointer while presenting (CV-20.4). */
  function handlePresentationPointerMove(event: PointerEvent) {
    if (!layout.isPresenting || layout.presentation.tool !== "laser") {
      return;
    }
    layout.presentation.moveLaser(flowPointOf(event), performance.now());
    fadeLaserTrail();
  }

  /** Double-clicking a text opens it for editing, whatever the tool (CV-20.5). */
  function handlePresentationDoubleClick(event: MouseEvent) {
    if (!layout.isPresenting) {
      return;
    }
    event.stopPropagation();
    if ((event.target as HTMLElement).closest("[data-text-draft]")) {
      return;
    }
    const existingText = layout.presentation.textAt(flowPointOf(event));
    if (existingText && textDraft?.strokeId !== existingText.id) {
      textDraft = null;
      editTextStroke(existingText);
    }
  }

  /**
   * Presentation mode (CV-20.2, CV-20.3, CV-20.6): the canvas is read-only. With the Pan tool or
   * the laser pointer a main-button press reaches Svelte Flow, which pans (tables, notes and lines
   * ignore the pointer while presenting, see the style below); any other button pans with every
   * tool, as in the design preview. Pen, highlighter, arrow and box draw a stroke, and the eraser
   * removes each drawing it touches, a whole drag being one undo step. The Text tool opens a text
   * box where it is pressed, or edits the text there (CV-20.5); a press anywhere first saves the
   * text being typed.
   */
  function handlePresentationPointerDown(event: PointerEvent) {
    if ((event.target as HTMLElement).closest("[data-text-draft]")) {
      // Presses in the text being typed place the caret as usual.
      return;
    }
    const drawing = layout.presentation;
    const tool = drawing.tool;
    if (textDraft) {
      saveTextDraft();
      if (tool === "text" && event.button === 0) {
        event.stopPropagation();
        event.preventDefault();
        return;
      }
    }
    if ((tool === "pan" || tool === "laser") && event.button === 0) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    if (event.button !== 0) {
      panWithPointer(event);
      return;
    }
    if (tool === "text") {
      const point = flowPointOf(event);
      const existingText = drawing.textAt(point);
      if (existingText) {
        editTextStroke(existingText);
      } else {
        void openTextDraft({
          point,
          text: "",
          size: drawing.textSize(flowViewport.zoom),
          color: drawing.color,
        });
      }
      return;
    }
    if (tool === "pan" || tool === "laser") {
      return;
    }
    const point = flowPointOf(event);
    if (tool === "eraser") {
      let hasErased = drawing.eraseAt(point, eraserReachPixels / flowViewport.zoom, true);
      trackPointer(event, (moveEvent) => {
        const reach = eraserReachPixels / flowViewport.zoom;
        if (drawing.eraseAt(flowPointOf(moveEvent), reach, !hasErased)) {
          hasErased = true;
        }
      });
      return;
    }
    drawing.startStroke(tool, point, flowViewport.zoom);
    trackPointer(
      event,
      (moveEvent) => drawing.extendStroke(flowPointOf(moveEvent)),
      () => drawing.finishStroke(),
    );
  }

  /**
   * Shift and the main button on empty canvas start the lasso, kept from Svelte Flow's pan with a
   * capture listener (SPIKE-01); a plain drag still pans and a right-click starts neither. It
   * hit-tests the light index, so tables outside the view are selected too.
   */
  function handlePointerDownCapture(event: PointerEvent) {
    if (layout.isPresenting) {
      handlePresentationPointerDown(event);
      return;
    }
    const target = event.target as Element;
    const isOnEmptyCanvas =
      target.closest(".svelte-flow__pane") !== null &&
      target.closest(".svelte-flow__node, .svelte-flow__edge") === null;
    // A press on empty canvas takes the focus off a table, as in the design preview; the lasso
    // and Svelte Flow's pan cancel the press, which would otherwise leave it there, so the
    // table would show its focus ring after the next key.
    const focused = document.activeElement;
    if (isOnEmptyCanvas && focused instanceof HTMLElement && container?.contains(focused)) {
      focused.blur();
    }
    if (
      !event.shiftKey ||
      event.button !== 0 ||
      isDrawingRectangles ||
      isSpaceHeld ||
      canvas.tool === "pan" ||
      !target.closest(".svelte-flow__pane") ||
      target.closest(".svelte-flow__node, .svelte-flow__edge")
    ) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    const start = flow.screenToFlowPosition(
      { x: event.clientX, y: event.clientY },
      { snapToGrid: false },
    );
    lasso = { start, end: start, hasMoved: false };
    // Every table's box, read once from the light index; tables do not move while it is drawn.
    const tableBoxes = index.tables.map((entry) => ({
      id: entry.id,
      x: entry.x,
      y: entry.y,
      width: entry.w,
      height: entry.h,
    }));
    const pointerId = event.pointerId;
    /** The box's far corner follows the pointer, in diagram units, so also after a scroll. */
    const drawLassoTo = (pointer: ScreenPointer) => {
      if (!lasso) {
        return;
      }
      const end = flowPointOf(pointer);
      lasso = { start: lasso.start, end, hasMoved: true };
      const touched = tablesInLasso(tableBoxes, lassoBox(lasso.start, end));
      if (
        touched.size !== canvas.lassoTableIds.size ||
        [...touched].some((tableId) => !canvas.lassoTableIds.has(tableId))
      ) {
        canvas.lassoTableIds = touched;
      }
    };
    const move = (moveEvent: PointerEvent) => {
      if (!lasso) {
        return;
      }
      // Captured once the drag starts, as in the design preview, so the tables it passes over
      // do not show their hover while it is drawn.
      if (!lasso.hasMoved) {
        if (container && !container.hasPointerCapture(pointerId)) {
          container.setPointerCapture(pointerId);
        }
        scrollAtEdgeDuring(moveEvent, drawLassoTo);
      }
      drawLassoTo(moveEvent);
    };
    const finish = () => {
      stopScrollAtEdge();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      if (container?.hasPointerCapture(pointerId)) {
        container.releasePointerCapture(pointerId);
      }
      const hasLassoMoved = lasso?.hasMoved === true;
      lasso = null;
      if (hasLassoMoved) {
        canvas.releaseLasso((tableIds) => selection.selectMany(tableIds));
      } else {
        canvas.lassoTableIds = new Set();
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  // --- Double-click on empty canvas (TB-01.3) ---

  /**
   * A double-click on empty canvas adds a table there, as the design preview does: its top left
   * corner 120 units left of and 20 above the pointer, snapped, through the same action as the
   * Table button. Tables, lines, notes and the canvas controls keep their own double-click, and
   * so does a group's header, which renames the group in the preview (the groups slice).
   */
  function handleDoubleClick(event: MouseEvent) {
    const target = event.target as Element;
    // In the rectangles drawing a double-click on a rectangle zooms to its table (D3) and adds
    // no table.
    if (isDrawingRectangles) {
      const rectangleTableId = target.closest(".svelte-flow__pane")
        ? rectangleTableAt(event)
        : null;
      if (rectangleTableId !== null) {
        zoomToTable(rectangleTableId);
      }
      return;
    }
    if (
      layout.isPresenting ||
      !actions.isEditable ||
      !target.closest(".svelte-flow__pane") ||
      target.closest(".svelte-flow__node, .svelte-flow__edge, [data-relationship-grip]")
    ) {
      return;
    }
    const isOnGroupHeader = [...(container?.querySelectorAll("[data-group-header]") ?? [])].some(
      (header) => {
        const box = header.getBoundingClientRect();
        return (
          event.clientX >= box.left &&
          event.clientX <= box.right &&
          event.clientY >= box.top &&
          event.clientY <= box.bottom
        );
      },
    );
    if (isOnGroupHeader) {
      return;
    }
    const point = flow.screenToFlowPosition(
      { x: event.clientX, y: event.clientY },
      { snapToGrid: false },
    );
    void actions.addTableAt({
      x: layout.snap(point.x - 120),
      y: layout.snap(point.y - 20),
    });
  }

  // --- Right-click menus (SE-05) ---

  type ContextMenuTarget = {
    kind: ContextMenuKind;
    targetId?: Id;
    clientX: number;
    clientY: number;
    point: { x: number; y: number };
  };
  let contextMenu = $state.raw<ContextMenuTarget | null>(null);

  function openContextMenu(kind: ContextMenuKind, event: MouseEvent, targetId?: Id) {
    contextMenu = {
      kind,
      targetId,
      clientX: event.clientX,
      clientY: event.clientY,
      point: flow.screenToFlowPosition(
        { x: event.clientX, y: event.clientY },
        { snapToGrid: false },
      ),
    };
  }

  /**
   * A table offers its menu, one of several selected tables the several-tables menu (keeping them
   * selected, SE-05.4), empty canvas the canvas menu. Lines open their own (the edge calls back).
   */
  function handleContextMenu(event: MouseEvent) {
    if (layout.isPresenting) {
      event.preventDefault();
      return;
    }
    const element = event.target as Element;
    if (element.closest("input, textarea, [role=dialog], [role=toolbar], [role=menu]")) {
      return;
    }
    event.preventDefault();
    // The rectangles drawing offers no menus until the view is back above the cut-off (D3), and
    // a canvas that is only looked at has none (VH-03.1).
    if (isDrawingRectangles || canvas.isViewOnly) {
      return;
    }
    const tableNode = element.closest<HTMLElement>(
      ".svelte-flow__node-table, .svelte-flow__node-table-keys, .svelte-flow__node-table-collapsed, .svelte-flow__node-table-compact",
    );
    const tableId = tableNode?.dataset.id;
    // A group's header or a note offers its own menu and is selected, as in the design preview.
    const groupId = element
      .closest("[data-group-header]")
      ?.closest<HTMLElement>("[data-group-region]")?.dataset.groupRegion;
    const noteId = element.closest<HTMLElement>("[data-note-node]")?.dataset.noteNode;
    if (groupId) {
      selection.select(groupId);
      openContextMenu("group", event, groupId);
      return;
    }
    if (noteId) {
      selection.select(noteId);
      openContextMenu("note", event, noteId);
      return;
    }
    if (tableId) {
      const selectedTables = clipboard.selectedTableIds();
      if (selectedTables.length > 1 && selection.isSelected(tableId)) {
        openContextMenu("tables", event);
      } else {
        selection.select(tableId);
        openContextMenu("table", event, tableId);
      }
      return;
    }
    openContextMenu("canvas", event);
  }

  canvas.callbacks.openRelationshipMenu = (relationshipId, clientX, clientY) => {
    if (canvas.isViewOnly) {
      return;
    }
    contextMenu = {
      kind: "relationship",
      targetId: relationshipId,
      clientX,
      clientY,
      point: flow.screenToFlowPosition({ x: clientX, y: clientY }, { snapToGrid: false }),
    };
  };

  /** Whether a table is collapsed to its header (TB-13), from what the canvas has. */
  function isCollapsedTable(tableId: Id): boolean {
    const table = renderCache.objects.get(tableId);
    return table?.kind === "table" && table.collapsed;
  }

  /** Whether a table is locked in place (TB-14), from the light index (any table, in view or not). */
  function isLockedTable(tableId: Id): boolean {
    return index.get(tableId)?.locked === true;
  }

  /** A group's tables, which its menu locks or unlocks together (TB-14.1, as in the preview). */
  function groupTableIds(groupId: Id): Id[] {
    return index.tablesOf(groupId).map((table) => table.id);
  }

  /** Whether a group has tables and every one of them is locked. */
  function isGroupLocked(groupId: Id): boolean {
    const tableIds = groupTableIds(groupId);
    return tableIds.length > 0 && tableIds.every(isLockedTable);
  }

  const noteMenuColors = noteColorNames.map((colorName) => ({
    name: colorName,
    label: messages.noteColors[colorName],
    swatch: `var(--note-${colorName})`,
  }));

  const menuColors = tableColors.map((color) => ({
    name: color.name,
    label: messages.tableColors[color.name],
    swatch: `var(--table-${color.name})`,
  }));

  const contextMenuState = $derived.by((): ContextMenuState => {
    const target = contextMenu;
    if (target?.kind === "table" && target.targetId) {
      return {
        title: shownNameOf(index.get(target.targetId)),
        colors: menuColors,
        isCollapsed: isCollapsedTable(target.targetId),
        isLocked: isLockedTable(target.targetId),
        isFocusModeOn: layout.isFocusModeOn,
        groups: index.groups.map((group) => ({
          id: group.id,
          name: group.name,
          swatch: tableColorStyle(group.color),
        })),
      };
    }
    if (target?.kind === "group" && target.targetId) {
      return {
        title: index.get(target.targetId)?.name ?? "",
        isLocked: isGroupLocked(target.targetId),
        colors: [...groupColorChoices],
      };
    }
    if (target?.kind === "note") {
      return { colors: noteMenuColors };
    }
    if (target?.kind === "tables") {
      const selectedTables = clipboard.selectedTableIds();
      return {
        selectedTableCount: selectedTables.length,
        isCollapsed: selectedTables.every(isCollapsedTable),
        isLocked: selectedTables.every(isLockedTable),
      };
    }
    return { canPaste: clipboard.lastCopy !== null };
  });

  /**
   * What each item runs: the same registry command as its shortcut and menu item where it has
   * one (SE-05.3); an item left out does not apply here, as in the design preview (SE-05.4).
   */
  const contextMenuActions = $derived.by((): ContextMenuActions => {
    const target = contextMenu;
    const run = (commandId: CommandId) => () => commands.run(commandId);
    if (!target) {
      return {};
    }
    const zoomTo = run("view.zoomToSelection");
    const { viewTableDocs } = canvas.callbacks;
    const docsTableId = target.kind === "table" ? target.targetId : undefined;
    const docsActions: ContextMenuActions =
      viewTableDocs && docsTableId ? { viewDocs: () => viewTableDocs(docsTableId) } : {};
    const { showTableInCode } = canvas.callbacks;
    const showInCode =
      target.kind === "table" && target.targetId && showTableInCode && !layout.isPresenting
        ? { showInCode: () => showTableInCode(target.targetId!) }
        : {};
    if (!canvas.isEditable) {
      return target.kind === "canvas"
        ? { selectAll: run("edit.selectAll"), fitToView: run("view.fitToView") }
        : target.kind === "note"
          ? {}
          : {
              ...showInCode,
              ...docsActions,
              zoomTo,
              ...(target.kind === "relationship" ? {} : { copy: run("edit.copy") }),
            };
    }
    if (target.kind === "table" && target.targetId) {
      const tableId = target.targetId;
      return {
        rename: run("edit.rename"),
        setColor: (colorName) => {
          const color = tableColors.find((candidate) => candidate.name === colorName);
          if (color) {
            void actions.setTableColor(tableId, color.hex);
          }
        },
        moveToGroup: (groupId) => void notesAndGroups.setTablesGroup([tableId], groupId ?? null),
        newGroup: run("edit.group"),
        toggleCollapsed: () =>
          void actions.setTablesCollapsed([tableId], !isCollapsedTable(tableId)),
        toggleLocked: () => void actions.setTablesLocked([tableId], !isLockedTable(tableId)),
        toggleFocus: run("view.focusMode"),
        showInList: () => canvas.callbacks.revealTableInList(tableId),
        ...showInCode,
        ...docsActions,
        zoomTo,
        copy: run("edit.copy"),
        duplicate: run("edit.duplicate"),
        delete: run("edit.delete"),
      };
    }
    if (target.kind === "group" && target.targetId) {
      const groupId = target.targetId;
      return {
        rename: () => (canvas.groupToRename = groupId),
        setColor: (colorName) => void notesAndGroups.setGroupColor(groupId, colorName),
        zoomTo,
        copy: run("edit.copy"),
        toggleLocked: () =>
          void actions.setTablesLocked(groupTableIds(groupId), !isGroupLocked(groupId)),
        delete: run("edit.delete"),
      };
    }
    if (target.kind === "note" && target.targetId) {
      const noteId = target.targetId;
      return {
        setColor: (colorName) =>
          void notesAndGroups.setNoteColor(noteId, colorName as NoteColorName),
        editNote: () => (canvas.noteToEdit = noteId),
        duplicate: run("edit.duplicate"),
        delete: run("edit.delete"),
      };
    }
    if (target.kind === "tables") {
      return {
        groupThem: run("edit.group"),
        align: (alignment) => void actions.alignTables(clipboard.selectedTableIds(), alignment),
        distribute: (axis) => void actions.distributeTables(clipboard.selectedTableIds(), axis),
        toggleCollapsed: () => {
          const selectedTables = clipboard.selectedTableIds();
          void actions.setTablesCollapsed(selectedTables, !selectedTables.every(isCollapsedTable));
        },
        toggleLocked: () => {
          const selectedTables = clipboard.selectedTableIds();
          void actions.setTablesLocked(selectedTables, !selectedTables.every(isLockedTable));
        },
        zoomTo,
        copy: run("edit.copy"),
        duplicate: run("edit.duplicate"),
        delete: run("edit.delete"),
      };
    }
    if (target.kind === "relationship" && target.targetId) {
      const relationshipId = target.targetId;
      const line = renderCache.objects.get(relationshipId);
      const isReversed = line?.kind === "relationship" && line.flow_reversed;
      return {
        ...(line?.kind === "relationship" && line.route
          ? { tidyLine: () => tidyLine(relationshipId) }
          : {}),
        ...(line?.kind === "relationship" && (line.bend || line.route)
          ? { resetLine: () => void relationshipActions.setBend(relationshipId, null) }
          : {}),
        reverseFlow: () => void relationshipActions.setFlowReversed(relationshipId, !isReversed),
        zoomTo,
        delete: run("edit.delete"),
      };
    }
    return {
      addTableHere: () =>
        void actions.addTableAt({
          x: layout.snap(target.point.x - 20),
          y: layout.snap(target.point.y - 20),
        }),
      addNoteHere: () =>
        canvas.callbacks.addNoteAt({
          x: layout.snap(target.point.x),
          y: layout.snap(target.point.y),
        }),
      paste: run("edit.paste"),
      selectAll: run("edit.selectAll"),
      fitToView: run("view.fitToView"),
    };
  });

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
    if (
      event.code === "Space" &&
      !isTyping(event.target) &&
      !isOnFocusStop(event.target) &&
      !event.repeat
    ) {
      isSpaceHeld = true;
    }
  }

  /** Space on a table, button or note selects or presses it, as on the preview (TH-04.2). */
  function isOnFocusStop(target: EventTarget | null): boolean {
    return (
      target instanceof Element &&
      target.closest(".svelte-flow__node, button, [role=button]") !== null
    );
  }

  // --- Keys on and between tables (TH-04.2) ---

  function handleTableKeys(event: KeyboardEvent) {
    handleCanvasKeyboard(event, {
      root: container!,
      tables: () => index.tables,
      viewRect: () => viewport.viewRect(),
      centerOn: (box) => viewport.centerOn(box),
      select: (tableId) => selection.select(tableId),
      toggle: (tableId) => selection.toggle(tableId),
      revealTableInList: (tableId) => canvas.callbacks.revealTableInList(tableId),
    });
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
      isLargeDiagram: () => session.counts.tables > mostTablesOfSmallView,
      setViewport: (next, duration) => {
        // Svelte Flow's own glide zooms far out and back in on a long way, which restyles every
        // element of the canvas in each frame (CM-03.6). A jump keeps its zoom (CM-07.2), as the
        // design preview's scrolling does.
        moveCount += 1;
        if (duration === 0 && isFarFromDrawing(next)) {
          leaveAndJump(next);
          return;
        }
        const isSameZoom = Math.abs(next.zoom - flow.getViewport().zoom) < zoomRoundingError;
        const interpolate = isSameZoom ? "linear" : "smooth";
        void flow.setViewport(next, duration > 0 ? { duration, interpolate } : undefined);
      },
    });
    // The whole page, so Tab into the tables from the left panel or the canvas tools starts at
    // the first (or last) table in reading order.
    document.addEventListener("keydown", handleTableKeys, { capture: true });
    return () => {
      element.removeEventListener("wheel", handleWheel, { capture: true });
      document.removeEventListener("keydown", handleTableKeys, { capture: true });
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
      reusablePlainLines = new Map();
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
    moveCount += 1;
    stopScrollAtEdge();
    cancelAnimationFrame(laserFrame);
    if (throttleTimer) {
      clearTimeout(throttleTimer);
    }
    drawGeneration += 1;
  });

  // The design preview's blueprint grid (CV-02.3): lines 24 px apart on screen, a stronger one
  // every 120, that do not scale with zoom, anchored where the preview's board starts: its padding
  // (at least 1,200, or a screen) before the left-most and top-most object, or before 0, 0.
  // It is a layer of its own one cell larger than the view, moved within a cell, so a pan frame
  // only moves that layer instead of painting the canvas again (PF-01.5, #694).
  const contentBounds = $derived(index.bounds());
  const gridShift = $derived.by(() => {
    const zoom = flowViewport.zoom;
    const padding = Math.max(
      1200,
      Math.ceil(Math.max(viewSize.width || 1280, viewSize.height || 720) / zoom),
    );
    const anchorX = Math.min(0, contentBounds?.x ?? 0) - padding;
    const anchorY = Math.min(0, contentBounds?.y ?? 0) - padding;
    const pixelRatio = devicePixelRatio.current ?? 1;
    const left = gridOffsetOnScreen(anchorX, zoom, flowViewport.x, pixelRatio);
    const top = gridOffsetOnScreen(anchorY, zoom, flowViewport.y, pixelRatio);
    return {
      x: gridShiftWithinCell(left, pixelRatio),
      y: gridShiftWithinCell(top, pixelRatio),
    };
  });

  const cursorClass = $derived(isSpaceHeld || canvas.tool === "pan" ? "canvas-pan-cursor" : "");
</script>

<svelte:window
  onkeydown={handleKeyDown}
  onkeyup={handleKeyUp}
  onblur={() => (isSpaceHeld = false)}
/>

<!-- The canvas takes right-clicks for its menus (SE-05) inside the labelled canvas section; the
     menu bar and the Tables list are the keyboard ways. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  bind:this={container}
  class="diagram-canvas relative h-full w-full bg-canvas {cursorClass} {canvas.isConnecting
    ? 'is-connecting'
    : ''} {flowViewport.zoom < restingDotsUnpaintedBelowZoom
    ? 'resting-dots-unpainted'
    : ''} {presentationCursor}"
  style="--canvas-zoom: {styledZoom};"
  data-detail={detail}
  data-testid="diagram-canvas"
  onpointerdowncapture={handlePointerDownCapture}
  onpointermove={handlePresentationPointerMove}
  ondblclickcapture={handlePresentationDoubleClick}
  oncontextmenu={handleContextMenu}
  ondblclick={handleDoubleClick}
>
  <!-- The grid (CV-02.3): the design preview's blueprint lines by default, drawn with the
       preview's own grid style on a layer that only moves (PF-01.5), or the shared dot grid,
       which scales with zoom, behind the diagram. -->
  {#if layout.gridStyle === "lines"}
    <div class="blueprint-grid-clip" aria-hidden="true">
      <div
        class="blueprint-grid blueprint-grid-layer"
        data-blueprint-grid
        style="transform: translate({gridShift.x}px, {gridShift.y}px);"
      ></div>
    </div>
  {:else if layout.gridStyle === "dots"}
    <DotGrid zoom={flowViewport.zoom} originX={flowViewport.x} originY={flowViewport.y} />
  {/if}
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
    elementsSelectable={!layout.isPresenting}
    nodesDraggable={areTablesDraggable}
    autoPanOnNodeDrag={false}
    autoPanOnConnect={false}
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
    onpaneclick={({ event }) => {
      // In the rectangles drawing a click on a rectangle selects its table (D3). It is read
      // here, from the pane's own click, since this handler would clear a selection made by
      // any other click listener.
      const rectangleTableId = rectangleTableAt(event);
      if (rectangleTableId !== null) {
        selection.select(rectangleTableId);
        return;
      }
      if (!event.shiftKey) {
        selection.clear();
      }
    }}
    onnodedragstart={handleDragStart}
    onnodedrag={handleDrag}
    onnodedragstop={handleDragStop}
  >
    <!-- The plain lines (PF-01.4): below 25% from 500 lines, the lines without ends that are not
         highlighted, one path each in Svelte Flow's back layer under the edges and tables. -->
    {#if plainLines.length > 0}
      <PlainLinesLayer {plainLines} view={screenView} />
    {/if}
    <!-- Snap guides and the lasso in the view's own zoomed layer, as the design preview draws
         them in its scaled one, above every table (also the selected ones Svelte Flow lifts to
         z-index 1000). -->
    {#if alignmentGuides.length > 0 || lassoRectangle}
      <ViewportPortal
        target="front"
        aria-hidden="true"
        class="pointer-events-none absolute top-0 left-0 z-2000"
      >
        <SelectionOverlays
          guides={alignmentGuides}
          lasso={lassoRectangle}
          zoom={flowViewport.zoom}
        />
      </ViewportPortal>
    {/if}
    <!-- Presentation drawings (CV-20.3) in the zoomed layer, so they move and zoom with the
         diagram, above tables and notes as in the design preview. -->
    {#if layout.isPresenting}
      <ViewportPortal
        target="front"
        aria-hidden="true"
        class="pointer-events-none absolute top-0 left-0 z-2000"
      >
        <PresentationLayer
          strokes={layout.presentation.strokes}
          draftStroke={layout.presentation.draftStroke}
          laserTrail={layout.presentation.laserTrail}
          zoom={flowViewport.zoom}
          now={laserClock}
          editingStrokeId={textDraft?.strokeId ?? null}
          laserColor={layout.presentation.color}
          laserSize={layout.presentation.size}
        />
      </ViewportPortal>
    {/if}
    <!-- The text being typed (CV-20.5), in a portal of its own so it stays in the accessibility
         tree; only the box takes the pointer (see the style below). -->
    {#if layout.isPresenting && textDraft}
      <ViewportPortal target="front" class="pointer-events-none absolute top-0 left-0 z-2000">
        <PresentationTextField
          draft={textDraft}
          zoom={flowViewport.zoom}
          onInput={(text) => {
            if (textDraft) {
              textDraft.text = text;
            }
          }}
          onSave={saveTextDraft}
          onCancel={() => (textDraft = null)}
          bind:field={textDraftField}
        />
      </ViewportPortal>
    {/if}
  </SvelteFlow>

  <!-- The rectangles drawing (PF-01.6, D3): over the pane, in the same box, taking no pointer
       events, so a drag pans beneath; a click selects a table, a double-click zooms to it (the
       pane's click and the canvas's double-click hit-test through the layer). -->
  {#if isDrawingRectangles}
    <TableRectanglesLayer
      bind:this={rectanglesLayer}
      tables={index.tables}
      lines={rectangleLines}
      view={screenView}
      selectedTableIds={selection.selectedIdSet}
    />
  {/if}

  <!-- A canvas that is only looked at highlights a selected line without its popup, whose every
       control edits the line (VH-03.1). -->
  {#if selection.selectedRelationshipId && popupLayout && !canvas.isViewOnly}
    <RelationshipPopup
      {session}
      {index}
      relationshipId={selection.selectedRelationshipId}
      left={popupLayout.left}
      top={popupLayout.top}
      bottom={popupLayout.bottom}
      growsUpward={popupLayout.growsUpward}
      canTidyLine={canTidySelectedLine}
      onTidyLine={() =>
        selection.selectedRelationshipId && tidyLine(selection.selectedRelationshipId)}
      canResetLine={Boolean(selectedRelationship?.bend || selectedRelationship?.route)}
      isFlowReversed={selectedRelationship?.flow_reversed === true}
    />
  {/if}

  <CanvasContextMenuView
    kind={contextMenu?.kind ?? null}
    clientX={contextMenu?.clientX ?? 0}
    clientY={contextMenu?.clientY ?? 0}
    state={contextMenuState}
    actions={contextMenuActions}
    schemaPauseReason={canvas.schemaPauseReason}
    onClose={() => (contextMenu = null)}
  />

  {#if canvas.hoveredLine && hoveredLineText && container}
    {@const containerBox = container.getBoundingClientRect()}
    <LineHoverTooltip
      text={hoveredLineText}
      left={canvas.hoveredLine.clientX - containerBox.left}
      top={canvas.hoveredLine.clientY - containerBox.top}
    />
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
</div>

<style>
  /* Presenting (CV-20.2): tables, notes, groups, lines and their handles ignore the pointer, so a
     press anywhere pans or goes to the drawing tool. */
  .is-presenting :global(.svelte-flow__viewport),
  .is-presenting :global(.svelte-flow__viewport *) {
    pointer-events: none;
  }

  /* The text being typed takes the pointer, so a click places the caret. */
  .is-presenting :global(.svelte-flow__viewport [data-text-draft]) {
    pointer-events: auto;
  }

  /* Svelte Flow's own colors follow the app's theme, not the system's (TH-01.3): its
     defaults use light-dark() with the color scheme it is given and would paint over the
     container's canvas color and grid (CV-02.3), so it is transparent and takes our tokens. */
  /* The blueprint grid's layer (PF-01.5): one 120 px cell larger than the view up and left, moved
     within a cell by a transform on its own compositor layer, clipped to the canvas. */
  .blueprint-grid-clip {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }
  .blueprint-grid-layer {
    position: absolute;
    top: -120px;
    left: -120px;
    width: calc(100% + 120px);
    height: calc(100% + 120px);
    background-position: 0 0;
    will-change: transform;
  }
  .diagram-canvas :global(.svelte-flow) {
    background: transparent;
    --xy-background-color: var(--canvas);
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
  /* Zoomed out (`restingDotsUnpaintedBelowZoom`), a resting dot (see-through until the table is
     hovered, selected or a line is drawn) is not painted: each see-through dot added paint and
     layer work on every frame a pan mounts tables (CV-25.4, the plan's measurements.md T2). It
     keeps its box, so Svelte Flow still measures it where the lines end, and its computed
     opacity, so it draws and reads the same. */
  .diagram-canvas.resting-dots-unpainted
    :global([data-table-node]:not(:hover) .column-dot.opacity-0) {
    visibility: hidden;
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
  .diagram-canvas :global(.relationship-hit-area) {
    stroke: transparent;
    stroke-width: 12;
    pointer-events: stroke;
    cursor: pointer;
  }
  .diagram-canvas :global(.relationship-edge.is-selected .relationship-hit-area) {
    cursor: move;
  }
  /* A group's region lets the pointer through to the canvas, as in the design preview: dragging
     over it pans, Shift-dragging draws the lasso (SE-01). Its header joins with the groups slice. */
  .diagram-canvas :global(.svelte-flow__node-group-region) {
    pointer-events: none;
  }
  /* A table reached with the keyboard shows the design preview's focus ring on its card
     (table-node.svelte), not the browser's outline around the node. */
  .diagram-canvas :global(.svelte-flow__node:focus-visible) {
    outline: none;
  }
  .canvas-pan-cursor :global(.svelte-flow__pane),
  .canvas-pan-cursor :global(.svelte-flow__node) {
    cursor: grab;
  }
  .canvas-pan-cursor :global(.svelte-flow__pane.dragging) {
    cursor: grabbing;
  }
</style>
