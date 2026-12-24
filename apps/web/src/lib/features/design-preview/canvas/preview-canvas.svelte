<script lang="ts">
  // The canvas of the editor's design preview (11-ui-architecture.md, Canvas): groups, tables,
  // notes and relationship lines on the blueprint grid, with the add toolbar at the top and the
  // control bar and minimap at the bottom right. Gestures:
  // - drag a table, note or group header to move it (one undo step, snapped to the grid);
  // - drag from a column's dot to another column to draw a relationship (RL-01);
  // - drag empty canvas to pan (or use the pan tool, or hold Space); double-click it to add a
  //   table there; click a relationship to select it and delete it.
  // Svelte Flow replaces this in Phase 1; the behavior is the design to match.
  import FolderPlusIcon from "@lucide/svelte/icons/folder-plus";
  import StickyNoteIcon from "@lucide/svelte/icons/sticky-note";
  import Table2Icon from "@lucide/svelte/icons/table-2";
  import { flushSync, onDestroy, onMount, tick, untrack } from "svelte";

  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import {
    addNoteAtViewCenter,
    addTableAt,
    addTableAtViewCenter,
    groupSelection,
  } from "#lib/features/design-preview/editor-actions.ts";
  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import type {
    GroupColorName,
    ManualRoute,
    RelationshipKind,
    SampleTable,
  } from "#lib/features/design-preview/sample-schema.ts";
  import {
    type ColumnEnd,
    usePreviewDiagram,
  } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import { leaveRegionOnTab } from "#lib/features/shell/focus-outside-region.ts";
  import { messages } from "#lib/i18n/en.ts";

  import CanvasContextMenu, { type ContextMenuTarget } from "./canvas-context-menu.svelte";
  import CanvasControls from "./canvas-controls.svelte";
  import { diagramIssues } from "../preview-issues.ts";
  import CanvasMinimap from "#lib/features/canvas-ui/canvas-minimap.svelte";
  import CanvasTips from "#lib/features/canvas-ui/canvas-tips.svelte";
  import { groupColorChoices } from "#lib/features/canvas-ui/group-colors.ts";
  import DotGrid from "#lib/features/canvas-ui/dot-grid.svelte";
  import { edgeScrollDirection, edgeScrollSpeed } from "#lib/features/canvas-ui/edge-scroll.ts";
  import GroupRegion from "#lib/features/canvas-ui/group-region.svelte";
  import {
    minimapBoundsAround,
    minimapViewFrame,
  } from "#lib/features/canvas-ui/minimap-geometry.ts";
  import { resizedNoteBounds, type NoteResizeHandle } from "#lib/features/canvas-ui/note-styles.ts";
  import SchemaPauseNotice from "#lib/features/canvas-ui/schema-pause-notice.svelte";
  import StickyNote from "#lib/features/canvas-ui/sticky-note.svelte";
  import {
    type CornerHandle,
    cornerCount,
    manualRouteFromPoints,
    manualRoutePath,
    normalizedRoute,
    type RouteSegment,
    routeWithCornerMoved,
    routeWithSegmentMoved,
    tidiedRoute,
    visibleRouteHandles,
  } from "#lib/features/canvas-ui/manual-route.ts";
  import PresentationBar from "../../canvas-ui/presentation/presentation-bar.svelte";
  import PresentationLayer from "../../canvas-ui/presentation/presentation-layer.svelte";
  import PresentationTextField from "../../canvas-ui/presentation/presentation-text-field.svelte";
  import type {
    DrawingStroke,
    TextDraft,
  } from "../../canvas-ui/presentation/presentation-drawing.svelte.ts";
  import { relationshipEnds } from "#lib/features/canvas-ui/relationship-ends.ts";
  import {
    type AlignmentGuide,
    guidedPosition as sharedGuidedPosition,
    guideReachPixels,
  } from "#lib/features/canvas-ui/alignment-guides.ts";
  import { lassoBox, tablesInLasso } from "#lib/features/canvas-ui/lasso.ts";
  import LineLabel from "#lib/features/canvas-ui/line-label.svelte";
  import { lineLabelText } from "#lib/features/canvas-ui/line-label.ts";
  import LineHoverTooltip from "#lib/features/canvas-ui/line-hover-tooltip.svelte";
  import { lineHoverText, type HoveredLine } from "#lib/features/canvas-ui/line-hover.ts";
  import RelationshipLine from "#lib/features/canvas-ui/relationship-line.svelte";
  import RouteHandles from "#lib/features/canvas-ui/route-handles.svelte";
  import SelectionOverlays from "#lib/features/canvas-ui/selection-overlays.svelte";
  import {
    columnRowMiddle,
    groupRegion,
    type Rectangle,
    relationshipPath,
    tableContentWidth,
    tableHeight,
    tableMinimumWidthFor,
  } from "./table-geometry.ts";
  import { searchedNameOf } from "../searched-name.ts";
  import RelationshipPopup from "./relationship-popup.svelte";
  import { shownColumnDisplay } from "./shown-column-display.ts";
  import TableNode from "./table-node.svelte";
  import {
    canvasTabOrder,
    canvasTabRowTolerance,
  } from "#lib/features/canvas-ui/canvas-tab-order.ts";
  import { tableKeyStep } from "#lib/features/canvas-ui/canvas-table-keys.ts";

  type Point = { x: number; y: number };
  type Gesture =
    | { kind: "pan"; pointer: Point; scrollLeft: number; scrollTop: number; hasMoved: boolean }
    | {
        kind: "move-table" | "move-note";
        id: string;
        pointer: Point;
        diagramStart: Point;
        start: Point;
        hasMoved: boolean;
      }
    | {
        /** A group's tables, or several selected tables (`id` is the table pressed). */
        kind: "move-group" | "move-tables";
        id: string;
        pointer: Point;
        diagramStart: Point;
        starts: Map<string, Point>;
        hasMoved: boolean;
      }
    | { kind: "lasso"; pointer: Point; diagramStart: Point; end: Point; hasMoved: boolean }
    | {
        /** Presentation mode: a pen, highlighter, arrow or box stroke being drawn. */
        kind: "draw";
        pointer: Point;
        diagramStart: Point;
        hasMoved: boolean;
      }
    | {
        /** Presentation mode: the eraser; `hasErased` makes the drag one drawing undo step. */
        kind: "erase";
        pointer: Point;
        diagramStart: Point;
        hasMoved: boolean;
        hasErased: boolean;
      }
    | {
        /** Dragging a selected table's corner or header edge: its width from that side. */
        kind: "resize-table";
        id: string;
        edge: "left" | "right";
        pointer: Point;
        diagramStart: Point;
        start: { x: number; width: number };
        hasMoved: boolean;
      }
    | {
        /** Dragging a segment or corner handle of a selected line. */
        kind: "reroute";
        id: string;
        handle: { segment: RouteSegment } | { corner: CornerHandle };
        pointer: Point;
        diagramStart: Point;
        /** Where the handle was when the drag started. */
        handleStart: Point;
        startRoute: ManualRoute;
        hasMoved: boolean;
      }
    | {
        kind: "bend";
        id: string;
        pointer: Point;
        diagramStart: Point;
        startBend: Point;
        hasMoved: boolean;
      }
    | {
        kind: "resize-note";
        id: string;
        handle: NoteResizeHandle;
        pointer: Point;
        diagramStart: Point;
        startBounds: Rectangle;
        hasMoved: boolean;
      }
    | { kind: "connect"; source: ColumnEnd; start: Point; end: Point; target: ColumnEnd | null };

  type Props = {
    /** Optimized view (CV-25.3): tables lose rows when zoomed out, as the real canvas's levels. */
    isOptimizedViewOn?: boolean;
    /** The table menu's Show in code (CM-07.1). */
    onShowInCode: (tableId: string) => void;
  };

  let { isOptimizedViewOn = false, onShowInCode }: Props = $props();

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();

  /** Empty board around the diagram, so it can be panned past its edges. */
  /** The zoom that is drawn; `editor.zoom` is the zoom asked for (see the Zoom section below). */
  let renderZoom = $state(editor.leftCanvasView?.zoom ?? 1);
  /** The view's size in screen pixels, kept up to date by a resize observer. */
  let viewportSize = $state({ width: 800, height: 600 });
  /**
   * The empty margin around the diagram, in diagram units: at least one whole view at the
   * current zoom, so the canvas can be panned at any zoom (at 20% the diagram is small and the
   * board would otherwise fit inside the view, leaving nothing to pan).
   */
  const boardPadding = $derived(
    Math.max(1200, Math.ceil(Math.max(viewportSize.width, viewportSize.height) / renderZoom)),
  );
  const dragThreshold = 3;

  // Back from Code (CM-02.2) the canvas looks where it did, and what was asked of it before, or
  // while it was not on the page, is not done again.
  const viewToRestore = editor.leftCanvasView;
  if (viewToRestore) {
    editor.zoom = viewToRestore.zoom;
  }
  const requestsBefore = {
    locate: viewToRestore && editor.locateRequest,
    locateGroup: viewToRestore && editor.locateGroupRequest,
    zoomToSelection: viewToRestore ? editor.zoomToSelectionRequest : 0,
    fitToView: viewToRestore ? editor.fitToViewRequest : 0,
  };
  onMount(() => {
    if (viewToRestore && viewport) {
      viewport.scrollLeft = (viewToRestore.x - boardOrigin.x) * renderZoom;
      viewport.scrollTop = (viewToRestore.y - boardOrigin.y) * renderZoom;
      updateViewRectangle();
    }
  });
  onDestroy(() => {
    editor.leftCanvasView = { x: viewRectangle.x, y: viewRectangle.y, zoom: renderZoom };
  });

  let viewport = $state<HTMLDivElement | null>(null);
  let diagramLayer = $state<HTMLDivElement | null>(null);
  let gesture = $state<Gesture | null>(null);
  let isSpaceHeld = $state(false);
  let viewRectangle = $state<Rectangle>({ x: 0, y: 0, width: 800, height: 600 });
  /** The view's scroll offset, for the dot grid (CV-02.3), which does not scroll with the board. */
  let scrollOffset = $state({ left: 0, top: 0 });

  /**
   * The tables as the canvas shows them (feature 28): every column, only key columns (primary
   * and foreign keys), or names only (each table collapsed to its header). With Optimized view on
   * the zoom can draw less (CV-25.3); with it off every row stays at every zoom (CV-25.2). Editing
   * always goes through the diagram by id; these copies are only for drawing and geometry.
   */
  const columnDisplay = $derived(
    shownColumnDisplay(editor.columnDisplay, renderZoom, isOptimizedViewOn),
  );
  const displayedTables = $derived(
    diagram.tables.map((table) => {
      if (columnDisplay === "names") {
        return { ...table, isCollapsed: true };
      }
      if (columnDisplay === "keys") {
        return {
          ...table,
          columns: table.columns.filter(
            (column) => column.keyType === "primary" || diagram.foreignKeyColumnIds.has(column.id),
          ),
        };
      }
      return table;
    }),
  );

  /**
   * Dimmed tables: focus mode (feature 27) keeps the selected tables and the tables linked to
   * them; a search in the Tables list (feature 33) keeps the tables whose name or a column
   * matches. Matching columns are highlighted.
   */
  const searchTerm = $derived(editor.tableSearchText.trim().toLowerCase());
  const searchMatchColumnIds = $derived(
    new Set(
      searchTerm === ""
        ? []
        : diagram.tables.flatMap((table) =>
            table.columns
              .filter((column) => column.name.toLowerCase().includes(searchTerm))
              .map((column) => column.id),
          ),
    ),
  );
  const dimmedTableIds = $derived.by((): ReadonlySet<string> => {
    const dimmed: string[] = [];
    if (editor.isFocusModeOn && editor.selectedTableIds.length > 0) {
      const keptTableIds = [...editor.selectedTableIds];
      for (const relationship of diagram.relationships) {
        if (editor.selectedTableIds.includes(relationship.fromTableId)) {
          keptTableIds.push(relationship.toTableId);
        }
        if (editor.selectedTableIds.includes(relationship.toTableId)) {
          keptTableIds.push(relationship.fromTableId);
        }
      }
      dimmed.push(
        ...diagram.tables
          .filter((table) => !keptTableIds.includes(table.id))
          .map((table) => table.id),
      );
    }
    if (searchTerm !== "") {
      dimmed.push(
        ...diagram.tables
          .filter(
            (table) =>
              !searchedNameOf(diagram, table, searchTerm).includes(searchTerm) &&
              !table.columns.some((column) => searchMatchColumnIds.has(column.id)),
          )
          .map((table) => table.id),
      );
    }
    return new Set(dimmed);
  });

  /** Issues per table (feature 29), shown as a badge on its header. */
  const issueCountByTable = $derived.by(() => {
    const counts: Record<string, number> = {};
    for (const issue of diagramIssues(diagram)) {
      counts[issue.tableId] = (counts[issue.tableId] ?? 0) + 1;
    }
    return counts;
  });

  /** A line's label (feature 32): its kind, or its foreign key's constraint name (line-label.ts). */
  function lineLabelOf(relationship: {
    kind: RelationshipKind;
    constraintName?: string;
    fromTableId: string;
    fromColumnId: string;
  }) {
    return (
      lineLabelText(
        editor.lineLabels,
        {
          kind: relationship.kind,
          constraintName: relationship.constraintName ?? null,
          fromTableName: diagram.table(relationship.fromTableId)?.name ?? "",
          fromColumnName:
            diagram.column(relationship.fromTableId, relationship.fromColumnId)?.name ?? "",
        },
        diagram.dialect,
      ) ?? ""
    );
  }

  /** A colored line's theme token (RL-13.2); a line with no color is muted. */
  function lineColorOf(relationship: { color?: string }) {
    const { color } = relationship;
    return color?.startsWith("#") ? color : color && `var(--table-${color})`;
  }

  const groupRegions = $derived(
    diagram.groups.flatMap((group) => {
      const memberTables = displayedTables.filter((table) => table.groupId === group.id);
      const region = groupRegion(memberTables, editor.areCommentsShown);
      return region
        ? [{ id: group.id, color: group.color, group, region, tableCount: memberTables.length }]
        : [];
    }),
  );

  /** Everything drawn, in diagram coordinates. */
  const contentBounds = $derived.by((): Rectangle => {
    const rectangles: Rectangle[] = [
      ...displayedTables.map((table) => ({
        x: table.x,
        y: table.y,
        width: table.width,
        height: tableHeight(table, editor.areCommentsShown),
      })),
      ...diagram.notes,
      ...groupRegions.map((groupRegion) => groupRegion.region),
    ];
    if (rectangles.length === 0) {
      return { x: 0, y: 0, width: 800, height: 600 };
    }
    const left = Math.min(...rectangles.map((rectangle) => rectangle.x));
    const top = Math.min(...rectangles.map((rectangle) => rectangle.y));
    const right = Math.max(...rectangles.map((rectangle) => rectangle.x + rectangle.width));
    const bottom = Math.max(...rectangles.map((rectangle) => rectangle.y + rectangle.height));
    return { x: left, y: top, width: right - left, height: bottom - top };
  });

  /** The minimap shows the diagram with a margin; the view frame is clipped to it. */
  const minimapBounds = $derived(minimapBoundsAround(contentBounds));
  const minimapFrame = $derived(minimapViewFrame(minimapBounds, viewRectangle));
  const minimapGroupRegions = $derived(
    groupRegions.map((groupRegion) => ({
      id: groupRegion.id,
      ...groupRegion.region,
      color: `var(--table-${groupRegion.color})`,
    })),
  );
  const minimapTables = $derived(
    diagram.tables.map((table) => ({
      id: table.id,
      x: table.x,
      y: table.y,
      width: table.width,
      height: tableHeight(table, editor.areCommentsShown),
      color: `var(--table-${table.color})`,
    })),
  );
  const minimapNotes = $derived(
    diagram.notes.map((note) => ({
      id: note.id,
      x: note.x,
      y: note.y,
      width: note.width,
      height: note.height,
      color: `var(--note-${note.color})`,
    })),
  );

  // The board has no fixed edge (CV-01.1): it starts a padding's width before the left-most and
  // top-most object, wherever that is (negative positions too), and ends a padding after the
  // right-most and bottom-most one. `boardOrigin` is the diagram point at the board's top left.
  const boardOrigin = $derived({
    x: Math.min(0, contentBounds.x) - boardPadding,
    y: Math.min(0, contentBounds.y) - boardPadding,
  });
  const boardWidth = $derived(contentBounds.x + contentBounds.width + boardPadding - boardOrigin.x);
  const boardHeight = $derived(
    contentBounds.y + contentBounds.height + boardPadding - boardOrigin.y,
  );

  // When the board grows to the left or top, everything on it moves right or down on screen;
  // scrolling by the same amount keeps the view still, also in the middle of a drag.
  let previousBoardOrigin = { x: 0, y: 0 };
  let isBoardOriginKnown = false;
  $effect(() => {
    const origin = boardOrigin;
    untrack(() => {
      if (viewport && isBoardOriginKnown) {
        viewport.scrollLeft += (previousBoardOrigin.x - origin.x) * renderZoom;
        viewport.scrollTop += (previousBoardOrigin.y - origin.y) * renderZoom;
        updateViewRectangle();
      }
      previousBoardOrigin = { ...origin };
      isBoardOriginKnown = viewport !== null;
    });
  });
  const tableRectangles = $derived(
    displayedTables.map((table) => ({
      x: table.x,
      y: table.y,
      width: table.width,
      height: tableHeight(table, editor.areCommentsShown),
    })),
  );
  const tablesById = $derived(new Map(displayedTables.map((table) => [table.id, table])));

  /**
   * The line under the pointer (feature 23): it and its two columns are highlighted, and a
   * tooltip by the pointer names the link.
   */
  let hoveredLine = $state<HoveredLine | null>(null);
  let canvasSection = $state<HTMLElement | null>(null);

  function shownTableNameOf(tableId: string): string {
    const table = diagram.table(tableId);
    return table ? diagram.shownNameOf(table) : "";
  }

  const hoveredLineLabel = $derived.by(() => {
    const relationship = hoveredLine
      ? diagram.relationships.find((candidate) => candidate.id === hoveredLine?.relationshipId)
      : undefined;
    if (!relationship) {
      return null;
    }
    return lineHoverText({
      kind: relationship.kind,
      fromTableName: shownTableNameOf(relationship.fromTableId),
      fromColumnName:
        diagram.column(relationship.fromTableId, relationship.fromColumnId)?.name ?? "",
      toTableName: shownTableNameOf(relationship.toTableId),
      toColumnName: diagram.column(relationship.toTableId, relationship.toColumnId)?.name ?? "",
    });
  });

  const relationshipLines = $derived(
    diagram.relationships.flatMap((relationship) => {
      const fromTable = tablesById.get(relationship.fromTableId);
      const toTable = tablesById.get(relationship.toTableId);
      if (!fromTable || !toTable) {
        return [];
      }
      const line = relationship.route
        ? manualRoutePath(
            fromTable,
            columnRowMiddle(fromTable, relationship.fromColumnId, editor.areCommentsShown),
            toTable,
            columnRowMiddle(toTable, relationship.toColumnId, editor.areCommentsShown),
            relationship.route,
          )
        : relationshipPath(
            fromTable,
            relationship.fromColumnId,
            toTable,
            relationship.toColumnId,
            relationship.bend,
            tableRectangles,
            editor.areCommentsShown,
          );
      const isSelected = editor.isSelected("relationship", relationship.id);
      const isHighlighted =
        isSelected ||
        hoveredLine?.relationshipId === relationship.id ||
        editor.isTableSelected(fromTable.id) ||
        editor.isTableSelected(toTable.id);
      const ends = { fromEnd: line.manyEnd, toEnd: line.oneEnd };
      // An automatic line reads as a route too, so its handles start from what is drawn.
      const route =
        relationship.route ??
        manualRouteFromPoints(line.points, line.manyEnd.side, line.oneEnd.side);
      return [
        {
          relationship,
          isSelected,
          isHighlighted,
          ends,
          route,
          isManual: relationship.route !== undefined,
          fromTable,
          toTable,
          ...line,
        },
      ];
    }),
  );

  const highlightedColumnIds = $derived(
    new Set([
      ...relationshipLines
        .filter((line) => line.isHighlighted)
        .flatMap((line) => [line.relationship.fromColumnId, line.relationship.toColumnId]),
      ...searchMatchColumnIds,
    ]),
  );

  /** How many relationships touch each table (a self-reference counts once). */
  function relationshipCountOf(tableId: string): number {
    return diagram.relationships.filter(
      (relationship) => relationship.fromTableId === tableId || relationship.toTableId === tableId,
    ).length;
  }

  const selectedRelationshipLine = $derived(relationshipLines.find((line) => line.isSelected));
  /**
   * The selected line's handles: a pill on each segment long enough to grab and a dot on each
   * corner. While the line is automatic its free grip stays, so the dot under it is left out.
   */
  const selectedLineHandles = $derived.by(() => {
    const line = selectedRelationshipLine;
    if (!line) {
      return null;
    }
    // The grip is 16px with a ring: a handle closer than that on screen would sit under it.
    return visibleRouteHandles(
      line.route,
      line.ends,
      renderZoom,
      line.isManual ? null : line.middle,
    );
  });
  const canTidySelectedLine = $derived(
    selectedRelationshipLine !== undefined &&
      selectedRelationshipLine.isManual &&
      cornerCount(selectedRelationshipLine.route, selectedRelationshipLine.ends) > 2,
  );

  function tidySelectedLine() {
    const line = selectedRelationshipLine;
    if (!line) {
      return;
    }
    const route = tidiedRoute(
      line.route,
      line.fromTable,
      line.ends.fromEnd.y,
      line.toTable,
      line.ends.toEnd.y,
      tableRectangles,
      {
        from: tableHeight(line.fromTable, editor.areCommentsShown),
        to: tableHeight(line.toTable, editor.areCommentsShown),
      },
    );
    diagram.tidyRelationshipLine(line.relationship.id, route);
  }

  function startReroute(
    event: PointerEvent,
    handle: { segment: RouteSegment } | { corner: CornerHandle },
    handleStart: Point,
  ) {
    event.stopPropagation();
    const line = selectedRelationshipLine;
    if (!line || !viewport) {
      return;
    }
    gesture = {
      kind: "reroute",
      id: line.relationship.id,
      handle,
      pointer: { x: event.clientX, y: event.clientY },
      diagramStart: diagramPoint(event.clientX, event.clientY),
      handleStart,
      startRoute: $state.snapshot(line.route) as ManualRoute,
      hasMoved: false,
    };
    viewport.setPointerCapture(event.pointerId);
  }

  // The popup's ends keep the order they had when the line was selected: the table further
  // left on the canvas first, so the header reads like the diagram.
  let popupEnds = $state<{
    relationshipId: string;
    leftEnd: ColumnEnd;
    rightEnd: ColumnEnd;
  } | null>(null);
  $effect(() => {
    const relationship = selectedRelationshipLine?.relationship;
    if (!relationship) {
      popupEnds = null;
      return;
    }
    if (untrack(() => popupEnds?.relationshipId) === relationship.id) {
      return;
    }
    untrack(() => {
      const fromEnd = { tableId: relationship.fromTableId, columnId: relationship.fromColumnId };
      const toEnd = { tableId: relationship.toTableId, columnId: relationship.toColumnId };
      const fromX = diagram.table(fromEnd.tableId)?.x ?? 0;
      const toX = diagram.table(toEnd.tableId)?.x ?? 0;
      popupEnds =
        fromX <= toX
          ? { relationshipId: relationship.id, leftEnd: fromEnd, rightEnd: toEnd }
          : { relationshipId: relationship.id, leftEnd: toEnd, rightEnd: fromEnd };
    });
  });

  // The popup's size: the kind bar alone, or every option (RL-03).
  const compactPopupSize = { width: 228, height: 46 };
  const expandedPopupSize = { width: 352, height: 320 };
  const popupGap = 16;

  type PopupSide = "above" | "below" | "right" | "left";
  type PopupAlignment = "center" | "after" | "before";
  type PopupPlacement = {
    relationshipId: string;
    side: PopupSide;
    alignment: PopupAlignment;
    /** How far past the gap the popup moved to find clear space. */
    distance: number;
  };

  /** Where a diagram rectangle is in the canvas section, in screen pixels. */
  function onScreen(rectangle: Rectangle): Rectangle {
    return {
      x: (rectangle.x - viewRectangle.x) * renderZoom,
      y: (rectangle.y - viewRectangle.y) * renderZoom,
      width: rectangle.width * renderZoom,
      height: rectangle.height * renderZoom,
    };
  }

  function overlapArea(first: Rectangle, second: Rectangle): number {
    const width =
      Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x);
    const height =
      Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y);
    return width > 0 && height > 0 ? width * height : 0;
  }

  /**
   * The popup's rectangle for a placement. The kind bar stays where it is when the popup
   * expands: above the line the options grow upward (the bar is at the bottom), elsewhere they
   * grow downward.
   */
  function popupRectangle(
    point: Point,
    side: PopupSide,
    alignment: PopupAlignment,
    size: { width: number; height: number },
    distance = 0,
  ): Rectangle {
    // The left edge comes from the kind bar's width, so expanding only grows outward.
    const barWidth = compactPopupSize.width;
    const verticalTop =
      side === "above"
        ? point.y - popupGap - distance - size.height
        : side === "below"
          ? point.y + popupGap + distance
          : point.y - compactPopupSize.height / 2;
    const horizontalLeft =
      side === "right"
        ? point.x + popupGap + distance
        : side === "left"
          ? point.x - popupGap - distance - barWidth
          : alignment === "after"
            ? point.x + popupGap
            : alignment === "before"
              ? point.x - popupGap - barWidth
              : point.x - barWidth / 2;
    return { x: horizontalLeft, y: verticalTop, width: size.width, height: size.height };
  }

  /**
   * RL-03.2: picks the spot beside the bend point that keeps the popup in view, off the
   * relationship's own two tables and off the line itself (so its grip and end marks stay
   * visible), as near the point as possible. Other tables may be covered. Earlier candidates
   * win ties.
   */
  function choosePopupPlacement(
    line: NonNullable<typeof selectedRelationshipLine>,
  ): PopupPlacement {
    const sectionWidth = viewRectangle.width * renderZoom;
    const sectionHeight = viewRectangle.height * renderZoom;
    const point = onScreen({ x: line.middle.x, y: line.middle.y, width: 0, height: 0 });
    const size = editor.isRelationshipPopupExpanded ? expandedPopupSize : compactPopupSize;
    // The relationship's own two tables must stay visible; other tables may be covered.
    const endTableIds = new Set([line.relationship.fromTableId, line.relationship.toTableId]);
    const endTablesOnScreen = diagram.tables
      .filter((table) => endTableIds.has(table.id))
      .map((table) =>
        onScreen({
          x: table.x,
          y: table.y,
          width: table.width,
          height: tableHeight(table, editor.areCommentsShown),
        }),
      );
    const otherTablesOnScreen = diagram.tables
      .filter((table) => !endTableIds.has(table.id))
      .map((table) =>
        onScreen({
          x: table.x,
          y: table.y,
          width: table.width,
          height: tableHeight(table, editor.areCommentsShown),
        }),
      );
    const lineSegments = line.points.slice(1).map((end, index) => {
      const start = line.points[index] ?? end;
      const screenStart = onScreen({ x: start.x, y: start.y, width: 0, height: 0 });
      const screenEnd = onScreen({ x: end.x, y: end.y, width: 0, height: 0 });
      // A segment as a thin rectangle, a few pixels wide, so touching it counts.
      return {
        x: Math.min(screenStart.x, screenEnd.x) - 6,
        y: Math.min(screenStart.y, screenEnd.y) - 6,
        width: Math.abs(screenEnd.x - screenStart.x) + 12,
        height: Math.abs(screenEnd.y - screenStart.y) + 12,
      };
    });
    const candidates: { side: PopupSide; alignment: PopupAlignment }[] = [
      { side: "above", alignment: "center" },
      { side: "below", alignment: "center" },
      { side: "above", alignment: "after" },
      { side: "below", alignment: "after" },
      { side: "above", alignment: "before" },
      { side: "below", alignment: "before" },
      { side: "right", alignment: "center" },
      { side: "left", alignment: "center" },
    ];
    let best: { side: PopupSide; alignment: PopupAlignment; distance: number } = {
      side: "above",
      alignment: "center",
      distance: 0,
    };
    let bestCost = Number.POSITIVE_INFINITY;
    // Each side is tried close to the point first, then further out until there is room.
    const distances = [0, 32, 64, 96, 144, 192, 256];
    for (const [order, candidate] of candidates.entries()) {
      for (const distance of distances) {
        const rectangle = popupRectangle(
          point,
          candidate.side,
          candidate.alignment,
          size,
          distance,
        );
        const outOfView =
          Math.max(0, 8 - rectangle.x) +
          Math.max(0, 56 - rectangle.y) +
          Math.max(0, rectangle.x + rectangle.width - (sectionWidth - 8)) +
          Math.max(0, rectangle.y + rectangle.height - (sectionHeight - 8));
        const coveredEndTable = endTablesOnScreen.reduce(
          (total, table) => total + overlapArea(rectangle, table),
          0,
        );
        const coveredOtherTable = otherTablesOnScreen.reduce(
          (total, table) => total + overlapArea(rectangle, table),
          0,
        );
        const coveredLine = lineSegments.reduce(
          (total, segment) => total + overlapArea(rectangle, segment),
          0,
        );
        // Staying in view and off the line and the end tables come first; then nearness;
        // covering another table only breaks ties.
        // Prefer spots where the expanded popup would also fit, so expanding does not move it.
        const expandedRectangle = popupRectangle(
          point,
          candidate.side,
          candidate.alignment,
          expandedPopupSize,
          distance,
        );
        const expandedOutOfView =
          Math.max(0, 8 - expandedRectangle.x) +
          Math.max(0, 56 - expandedRectangle.y) +
          Math.max(0, expandedRectangle.x + expandedRectangle.width - (sectionWidth - 8)) +
          Math.max(0, expandedRectangle.y + expandedRectangle.height - (sectionHeight - 8));
        const cost =
          expandedOutOfView * 2 +
          outOfView * 1000 +
          coveredLine * 20 +
          coveredEndTable * 20 +
          distance * 3 +
          order * 4 +
          coveredOtherTable * 0.001;
        if (cost < bestCost) {
          bestCost = cost;
          best = { ...candidate, distance };
        }
      }
    }
    return { relationshipId: line.relationship.id, ...best };
  }

  // The placement is chosen when a line is selected and again after its bend moves; it is not
  // re-chosen when the popup expands, so the kind bar stays put.
  let popupPlacement = $state<PopupPlacement | null>(null);
  $effect(() => {
    const line = selectedRelationshipLine;
    const isGestureRunning = gesture !== null;
    void line?.path;
    void renderZoom;
    untrack(() => {
      if (!line) {
        popupPlacement = null;
        return;
      }
      const isSameLine = popupPlacement?.relationshipId === line.relationship.id;
      if (isGestureRunning && isSameLine) {
        return;
      }
      popupPlacement = choosePopupPlacement(line);
    });
  });

  // Expanding keeps the kind bar where it is when the whole popup fits there; when it does not
  // (no room above or below), the popup moves to the best spot with room for all of it.
  $effect(() => {
    const isExpanded = editor.isRelationshipPopupExpanded;
    untrack(() => {
      const line = selectedRelationshipLine;
      if (!line || !popupPlacement || !isExpanded) {
        return;
      }
      const sectionWidth = viewRectangle.width * renderZoom;
      const sectionHeight = viewRectangle.height * renderZoom;
      const point = onScreen({ x: line.middle.x, y: line.middle.y, width: 0, height: 0 });
      const expanded = popupRectangle(
        point,
        popupPlacement.side,
        popupPlacement.alignment,
        expandedPopupSize,
        popupPlacement.distance,
      );
      const fitsInView =
        expanded.x >= 8 &&
        expanded.y >= 56 &&
        expanded.x + expanded.width <= sectionWidth - 8 &&
        expanded.y + expanded.height <= sectionHeight - 8;
      if (!fitsInView) {
        popupPlacement = choosePopupPlacement(line);
      }
    });
  });

  const popupPosition = $derived.by(() => {
    const line = selectedRelationshipLine;
    if (!line || !popupPlacement) {
      return null;
    }
    const sectionWidth = viewRectangle.width * renderZoom;
    const sectionHeight = viewRectangle.height * renderZoom;
    const size = editor.isRelationshipPopupExpanded ? expandedPopupSize : compactPopupSize;
    const point = onScreen({ x: line.middle.x, y: line.middle.y, width: 0, height: 0 });
    const rectangle = popupRectangle(
      point,
      popupPlacement.side,
      popupPlacement.alignment,
      size,
      popupPlacement.distance,
    );
    const isAbove = popupPlacement.side === "above";
    return {
      left: Math.min(Math.max(8, rectangle.x), Math.max(8, sectionWidth - size.width - 8)),
      // Above the line the popup is placed by its bottom edge, so it grows upward.
      top: isAbove
        ? undefined
        : Math.min(Math.max(56, rectangle.y), Math.max(56, sectionHeight - size.height - 8)),
      bottom: isAbove
        ? Math.max(8, sectionHeight - (point.y - popupGap - popupPlacement.distance))
        : undefined,
      growsUpward: isAbove,
    };
  });

  // Coordinates

  function diagramPoint(clientX: number, clientY: number): Point {
    const layerRect = diagramLayer?.getBoundingClientRect();
    if (!layerRect) {
      return { x: 0, y: 0 };
    }
    return {
      x: (clientX - layerRect.left) / renderZoom,
      y: (clientY - layerRect.top) / renderZoom,
    };
  }

  /** Scroll so a diagram point sits in the middle of the view. */
  function centerOn(diagramX: number, diagramY: number, isSmooth: boolean) {
    if (!viewport) {
      return;
    }
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    viewport.scrollTo({
      left: (diagramX - boardOrigin.x) * renderZoom - viewport.clientWidth / 2,
      top: (diagramY - boardOrigin.y) * renderZoom - viewport.clientHeight / 2,
      behavior: isSmooth && !prefersReducedMotion ? "smooth" : "auto",
    });
  }

  function updateViewRectangle() {
    if (!viewport) {
      return;
    }
    scrollOffset = { left: viewport.scrollLeft, top: viewport.scrollTop };
    viewRectangle = {
      x: viewport.scrollLeft / renderZoom + boardOrigin.x,
      y: viewport.scrollTop / renderZoom + boardOrigin.y,
      width: viewport.clientWidth / renderZoom,
      height: viewport.clientHeight / renderZoom,
    };
    editor.viewRectangle = viewRectangle;
    editor.viewCenter = {
      x: viewRectangle.x + viewRectangle.width / 2,
      y: viewRectangle.y + viewRectangle.height / 2,
    };
  }

  // Zoom (CV-01.2). `renderZoom` is what is drawn; `editor.zoom` is the zoom asked for. Pinch
  // and wheel set both at once around the pointer; the zoom buttons and keys glide to theirs.
  let zoomAnimationFrame = 0;

  /** Draws `zoom` at once, keeping the diagram point under `anchor` (client pixels) in place. */
  function applyZoom(zoom: number, anchor?: { clientX: number; clientY: number }) {
    if (!viewport) {
      renderZoom = zoom;
      return;
    }
    const viewportRect = viewport.getBoundingClientRect();
    const anchorX =
      (anchor?.clientX ?? viewportRect.left + viewportRect.width / 2) - viewportRect.left;
    const anchorY =
      (anchor?.clientY ?? viewportRect.top + viewportRect.height / 2) - viewportRect.top;
    const diagramX = (viewport.scrollLeft + anchorX) / renderZoom + boardOrigin.x;
    const diagramY = (viewport.scrollTop + anchorY) / renderZoom + boardOrigin.y;
    renderZoom = zoom;
    flushSync();
    viewport.scrollLeft = (diagramX - boardOrigin.x) * zoom - anchorX;
    viewport.scrollTop = (diagramY - boardOrigin.y) * zoom - anchorY;
    updateViewRectangle();
  }

  $effect(() => {
    const targetZoom = editor.zoom;
    untrack(() => {
      if (Math.abs(targetZoom - renderZoom) < 0.0001) {
        return;
      }
      cancelAnimationFrame(zoomAnimationFrame);
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        applyZoom(targetZoom);
        return;
      }
      const startZoom = renderZoom;
      const startTime = performance.now();
      const duration = 180;
      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / duration);
        const eased = 1 - (1 - progress) ** 3;
        applyZoom(startZoom * (targetZoom / startZoom) ** eased);
        if (progress < 1) {
          zoomAnimationFrame = requestAnimationFrame(step);
        }
      };
      zoomAnimationFrame = requestAnimationFrame(step);
    });
  });

  /** Zooms to `zoom` at once around a point: pinch, Ctrl/Cmd + wheel and mouse wheel steps. */
  function zoomAroundPointer(zoom: number, clientX: number, clientY: number) {
    cancelAnimationFrame(zoomAnimationFrame);
    editor.setZoom(zoom);
    applyZoom(editor.zoom, { clientX, clientY });
  }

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

  // Wheel and pinch listeners are not passive, so the browser does not zoom the whole page.
  $effect(() => {
    const element = viewport;
    if (!element) {
      return;
    }
    const handleWheel = (event: WheelEvent) => {
      const isPinchOrZoomKey = event.ctrlKey || event.metaKey;
      if (!isPinchOrZoomKey && !isMouseWheel(event)) {
        return;
      }
      event.preventDefault();
      const pixels =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY;
      // Pinch deltas are small and frequent; wheel notches are large. Both scale smoothly.
      const sensitivity = isPinchOrZoomKey ? 0.01 : 0.0025;
      zoomAroundPointer(renderZoom * Math.exp(-pixels * sensitivity), event.clientX, event.clientY);
    };
    // Safari reports a trackpad pinch as gesture events with a running scale.
    let gestureStartZoom = 1;
    const handleGestureStart = (event: Event) => {
      event.preventDefault();
      gestureStartZoom = renderZoom;
    };
    const handleGestureChange = (event: Event) => {
      event.preventDefault();
      const gesture = event as Event & { scale: number; clientX: number; clientY: number };
      zoomAroundPointer(gestureStartZoom * gesture.scale, gesture.clientX, gesture.clientY);
    };
    element.addEventListener("wheel", handleWheel, { passive: false });
    element.addEventListener("gesturestart", handleGestureStart);
    element.addEventListener("gesturechange", handleGestureChange);
    return () => {
      element.removeEventListener("wheel", handleWheel);
      element.removeEventListener("gesturestart", handleGestureStart);
      element.removeEventListener("gesturechange", handleGestureChange);
    };
  });

  $effect(() => {
    if (!viewport) {
      return;
    }
    const resizeObserver = new ResizeObserver(() => {
      if (viewport) {
        viewportSize = { width: viewport.clientWidth, height: viewport.clientHeight };
      }
      updateViewRectangle();
    });
    resizeObserver.observe(viewport);
    return () => resizeObserver.disconnect();
  });

  // Locate (NV-02, CV-08): scroll the requested table to the middle of the view.
  $effect(() => {
    const request = editor.locateRequest;
    const table =
      request && request !== requestsBefore.locate ? tablesById.get(request.tableId) : undefined;
    if (!table) {
      return;
    }
    untrack(() =>
      centerOn(
        table.x + table.width / 2,
        table.y + tableHeight(table, editor.areCommentsShown) / 2,
        true,
      ),
    );
  });

  // Locate a group from the Tables list: its region in the middle of the view.
  $effect(() => {
    const request = editor.locateGroupRequest;
    const region =
      request && request !== requestsBefore.locateGroup
        ? groupRegions.find((groupRegionItem) => groupRegionItem.id === request.groupId)?.region
        : undefined;
    if (!region) {
      return;
    }
    untrack(() => centerOn(region.x + region.width / 2, region.y + region.height / 2, true));
  });

  // Fit to view (CV-17): the zoom that shows everything with a margin, then the diagram in the
  // middle. Runs when the editor opens and on every request.
  $effect(() => {
    if (editor.fitToViewRequest === requestsBefore.fitToView || !viewport) {
      return;
    }
    untrack(() => void fitBounds(contentBounds));
  });

  // Zoom to selection (feature 22, Shift+2): the selected tables, group, note or line fill the
  // view the way fit to view fills it with the whole diagram.
  $effect(() => {
    if (editor.zoomToSelectionRequest === requestsBefore.zoomToSelection || !viewport) {
      return;
    }
    untrack(() => {
      const bounds = selectionBounds();
      if (bounds) {
        void fitBounds(bounds);
      } else {
        toast(messages.selectSomethingToZoom);
      }
    });
  });

  /** The box around what is selected, in diagram units. */
  function selectionBounds(): Rectangle | undefined {
    const selection = editor.selection;
    let tableIds = editor.selectedTableIds;
    if (selection?.kind === "relationship") {
      const relationship = diagram.relationships.find((candidate) => candidate.id === selection.id);
      tableIds = relationship ? [relationship.fromTableId, relationship.toTableId] : [];
    }
    if (selection?.kind === "group") {
      return groupRegions.find((groupRegionItem) => groupRegionItem.id === selection.id)?.region;
    }
    if (selection?.kind === "note") {
      const note = diagram.notes.find((candidate) => candidate.id === selection.id);
      return note ? { x: note.x, y: note.y, width: note.width, height: note.height } : undefined;
    }
    const rectangles = tableRectangles.filter((_rectangle, index) =>
      tableIds.includes(diagram.tables[index]?.id ?? ""),
    );
    if (rectangles.length === 0) {
      return undefined;
    }
    const left = Math.min(...rectangles.map((rectangle) => rectangle.x));
    const top = Math.min(...rectangles.map((rectangle) => rectangle.y));
    const right = Math.max(...rectangles.map((rectangle) => rectangle.x + rectangle.width));
    const bottom = Math.max(...rectangles.map((rectangle) => rectangle.y + rectangle.height));
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  /** The zoom that shows the box with a margin (never below 45%, never above 100%), centered. */
  async function fitBounds(bounds: Rectangle) {
    if (!viewport) {
      return;
    }
    const margin = 80;
    // Never below 45%, so names stay readable on small screens; the rest is a pan away.
    cancelAnimationFrame(zoomAnimationFrame);
    editor.setZoom(
      Math.min(
        1,
        Math.max(
          0.45,
          Math.min(
            (viewport.clientWidth - margin) / bounds.width,
            (viewport.clientHeight - margin * 1.6) / bounds.height,
          ),
        ),
      ),
    );
    renderZoom = editor.zoom;
    await tick();
    centerOn(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2 + 24, false);
    updateViewRectangle();
  }

  // Gestures

  function isPanGesture(event: PointerEvent): boolean {
    return editor.tool === "pan" || isSpaceHeld || event.button === 1;
  }

  function startPan(event: PointerEvent) {
    if (!viewport) {
      return;
    }
    gesture = {
      kind: "pan",
      pointer: { x: event.clientX, y: event.clientY },
      scrollLeft: viewport.scrollLeft,
      scrollTop: viewport.scrollTop,
      hasMoved: false,
    };
    viewport.setPointerCapture(event.pointerId);
  }

  // Presentation mode (feature 5): the canvas is read-only. Every press is taken before it reaches
  // a table, note or line: the pan and laser tools pan, the drawing tools draw, the eraser erases.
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

  /** Enter, a click elsewhere or leaving the field saves the text (one drawing undo step). */
  function saveTextDraft() {
    const draft = textDraft;
    textDraft = null;
    if (draft) {
      editor.presentation.saveText(draft);
    }
  }

  /** Opens an existing text for editing with the Text tool. */
  function editTextStroke(stroke: DrawingStroke) {
    const [anchor] = stroke.points;
    editor.presentation.tool = "text";
    void openTextDraft({
      strokeId: stroke.id,
      point: anchor ?? { x: 0, y: 0 },
      text: stroke.text ?? "",
      size: stroke.width,
      color: stroke.color,
    });
  }

  $effect(() => {
    if (!editor.isPresenting) {
      textDraft = null;
    }
  });

  function handlePresentationPointerDown(event: PointerEvent) {
    if (!editor.isPresenting || !viewport) {
      return;
    }
    if ((event.target as HTMLElement).closest("[data-text-draft]")) {
      // Clicks in the text being typed place the caret as usual.
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    const drawing = editor.presentation;
    const tool = drawing.tool;
    if (textDraft) {
      saveTextDraft();
      if (tool === "text") {
        return;
      }
    }
    if (tool === "text" && event.button === 0) {
      const point = diagramPoint(event.clientX, event.clientY);
      const existingText = drawing.textAt(point);
      if (existingText) {
        editTextStroke(existingText);
      } else {
        void openTextDraft({
          point,
          text: "",
          size: drawing.textSize(renderZoom),
          color: drawing.color,
        });
      }
      return;
    }
    if (tool === "pan" || tool === "laser" || event.button !== 0) {
      startPan(event);
      return;
    }
    const point = diagramPoint(event.clientX, event.clientY);
    const pointer = { x: event.clientX, y: event.clientY };
    if (tool === "eraser") {
      const hasErased = drawing.eraseAt(point, 8 / renderZoom, true);
      gesture = { kind: "erase", pointer, diagramStart: point, hasMoved: false, hasErased };
    } else if (tool !== "text") {
      drawing.startStroke(tool, point, renderZoom);
      gesture = { kind: "draw", pointer, diagramStart: point, hasMoved: false };
    }
    viewport.setPointerCapture(event.pointerId);
  }

  /** While presenting, every part of the canvas shows the tool's cursor. */
  const presentationCursor = $derived.by(() => {
    if (!editor.isPresenting) {
      return "";
    }
    const tool = editor.presentation.tool;
    if (tool === "pan") {
      return "**:cursor-grab! cursor-grab!";
    }
    if (tool === "text") {
      return "**:cursor-text! cursor-text!";
    }
    return tool === "laser"
      ? "**:cursor-none! cursor-none!"
      : "**:cursor-crosshair! cursor-crosshair!";
  });

  /** Keeps the laser's trail fading while it has points. */
  function fadeLaserTrail() {
    cancelAnimationFrame(laserFrame);
    const step = () => {
      laserClock = performance.now();
      editor.presentation.fadeLaser(laserClock);
      laserFrame = editor.presentation.laserTrail.length > 0 ? requestAnimationFrame(step) : 0;
    };
    laserFrame = requestAnimationFrame(step);
  }

  /** The right-click menu (feature 17): what was right-clicked, or null when it is closed. */
  let contextMenuTarget = $state<ContextMenuTarget | null>(null);

  function handleContextMenu(event: MouseEvent) {
    const element = event.target as Element;
    if (editor.isPresenting) {
      event.preventDefault();
      return;
    }
    if (element.closest("[data-canvas-control], input, textarea, [data-text-draft]")) {
      return;
    }
    event.preventDefault();
    const point = diagramPoint(event.clientX, event.clientY);
    const where = {
      clientX: event.clientX,
      clientY: event.clientY,
      diagramX: point.x,
      diagramY: point.y,
    };
    const tableId = element.closest("[data-table-node]")?.getAttribute("data-table-node");
    const groupId = element
      .closest("[data-group-region] [role=button]")
      ?.closest("[data-group-region]")
      ?.getAttribute("data-group-region");
    const noteId = element.closest("[data-note-node]")?.getAttribute("data-note-node");
    const relationshipId = element
      .closest("[data-relationship-hit]")
      ?.getAttribute("data-relationship-hit");
    if (tableId) {
      if (editor.hasMultipleTablesSelected && editor.isTableSelected(tableId)) {
        contextMenuTarget = { kind: "tables", ...where };
      } else {
        editor.selectTable(tableId);
        contextMenuTarget = { kind: "table", id: tableId, ...where };
      }
    } else if (groupId) {
      editor.select({ kind: "group", id: groupId });
      contextMenuTarget = { kind: "group", id: groupId, ...where };
    } else if (noteId) {
      editor.select({ kind: "note", id: noteId });
      contextMenuTarget = { kind: "note", id: noteId, ...where };
    } else if (relationshipId) {
      editor.select({ kind: "relationship", id: relationshipId });
      contextMenuTarget = { kind: "relationship", id: relationshipId, ...where };
    } else {
      contextMenuTarget = { kind: "canvas", ...where };
    }
  }

  function handleBackgroundPointerDown(event: PointerEvent) {
    if ((event.target as HTMLElement).closest("[data-canvas-control]") || event.button === 2) {
      return;
    }
    if (event.shiftKey && event.button === 0 && !isPanGesture(event)) {
      startLasso(event);
      return;
    }
    startPan(event);
  }

  /** Shift-drag on empty canvas draws a box; the tables it touches are selected on release. */
  function startLasso(event: PointerEvent) {
    const start = diagramPoint(event.clientX, event.clientY);
    gesture = {
      kind: "lasso",
      pointer: { x: event.clientX, y: event.clientY },
      diagramStart: start,
      end: start,
      hasMoved: false,
    };
    pointerToCaptureOnDrag = event.pointerId;
  }

  function handleTablePointerDown(event: PointerEvent, tableId: string) {
    event.stopPropagation();
    if (event.button === 2) {
      return;
    }
    if (isPanGesture(event)) {
      startPan(event);
      return;
    }
    const table = diagram.table(tableId);
    if (!table || !viewport) {
      return;
    }
    if (event.shiftKey) {
      editor.toggleTableSelection(tableId);
      return;
    }
    if (table.isLocked) {
      // A locked table is selected but never dragged (feature 31).
      selectTableForEditing(tableId);
      return;
    }
    if (editor.hasMultipleTablesSelected && editor.isTableSelected(tableId)) {
      // Dragging one of several selected tables moves them all; a click selects only it.
      gesture = {
        kind: "move-tables",
        id: tableId,
        pointer: { x: event.clientX, y: event.clientY },
        diagramStart: diagramPoint(event.clientX, event.clientY),
        starts: new Map(
          diagram.tables
            .filter((candidate) => editor.isTableSelected(candidate.id))
            .map((candidate) => [candidate.id, { x: candidate.x, y: candidate.y }]),
        ),
        hasMoved: false,
      };
      pointerToCaptureOnDrag = event.pointerId;
      return;
    }
    selectTableForEditing(tableId);
    gesture = {
      kind: "move-table",
      id: tableId,
      pointer: { x: event.clientX, y: event.clientY },
      diagramStart: diagramPoint(event.clientX, event.clientY),
      start: { x: table.x, y: table.y },
      hasMoved: false,
    };
    pointerToCaptureOnDrag = event.pointerId;
  }

  function handleTableResizeStart(event: PointerEvent, tableId: string, edge: "left" | "right") {
    event.stopPropagation();
    const table = diagram.table(tableId);
    if (!table || event.button !== 0) {
      return;
    }
    gesture = {
      kind: "resize-table",
      id: tableId,
      edge,
      pointer: { x: event.clientX, y: event.clientY },
      diagramStart: diagramPoint(event.clientX, event.clientY),
      start: { x: table.x, width: table.width },
      hasMoved: false,
    };
    // Captured once the drag starts, so a double-click still reaches the corner.
    pointerToCaptureOnDrag = event.pointerId;
  }

  function fitTableWidth(tableId: string) {
    const table = diagram.table(tableId);
    if (table) {
      diagram.fitTableWidth(
        tableId,
        tableContentWidth(table, diagram.dialect === "mysql", diagram.schemaNameOf(table)),
      );
    }
  }

  function selectTableForEditing(tableId: string) {
    editor.selectTable(tableId);
    if (editor.isLeftPanelOpen) {
      editor.setLeftPanelTab("tables");
    }
  }

  function handleNotePointerDown(event: PointerEvent, noteId: string) {
    event.stopPropagation();
    if (event.button === 2) {
      return;
    }
    if (isPanGesture(event)) {
      startPan(event);
      return;
    }
    const note = diagram.notes.find((candidate) => candidate.id === noteId);
    if (!note || !viewport) {
      return;
    }
    editor.select({ kind: "note", id: noteId });
    gesture = {
      kind: "move-note",
      id: noteId,
      pointer: { x: event.clientX, y: event.clientY },
      diagramStart: diagramPoint(event.clientX, event.clientY),
      start: { x: note.x, y: note.y },
      hasMoved: false,
    };
    pointerToCaptureOnDrag = event.pointerId;
  }

  function handleGroupPointerDown(event: PointerEvent, groupId: string) {
    event.stopPropagation();
    if (event.button === 2) {
      // A right-click opens the context menu (feature 17) and starts no drag.
      return;
    }
    if (isPanGesture(event)) {
      startPan(event);
      return;
    }
    if (!viewport) {
      return;
    }
    editor.select({ kind: "group", id: groupId });
    if (editor.isLeftPanelOpen) {
      editor.setLeftPanelTab("inspector");
    }
    const starts = new Map(
      diagram.tables
        .filter((table) => table.groupId === groupId)
        .map((table) => [table.id, { x: table.x, y: table.y }]),
    );
    gesture = {
      kind: "move-group",
      id: groupId,
      pointer: { x: event.clientX, y: event.clientY },
      diagramStart: diagramPoint(event.clientX, event.clientY),
      starts,
      hasMoved: false,
    };
    pointerToCaptureOnDrag = event.pointerId;
  }

  /** Selects a line and starts dragging its middle segment; a click without moving only selects. */
  /**
   * Selects a line and starts moving its bend point; a click without moving only selects. From
   * the grip the point follows the pointer; from anywhere else on the line the point starts
   * where the line was grabbed, so the line is pulled from there.
   */
  function startBend(event: PointerEvent, relationshipId: string, isFromGrip: boolean) {
    event.stopPropagation();
    if (!viewport || event.button === 2) {
      return;
    }
    editor.select({ kind: "relationship", id: relationshipId });
    const relationship = diagram.relationships.find((candidate) => candidate.id === relationshipId);
    if (relationship?.route) {
      // A hand-shaped line moves by its handles; pressing the line only selects it.
      return;
    }
    const line = relationshipLines.find(
      (candidate) => candidate.relationship.id === relationshipId,
    );
    const currentBend = relationship?.bend ?? { x: 0, y: 0 };
    const grabPoint = diagramPoint(event.clientX, event.clientY);
    const startBend =
      isFromGrip || !line
        ? currentBend
        : {
            x: currentBend.x + grabPoint.x - line.middle.x,
            y: currentBend.y + grabPoint.y - line.middle.y,
          };
    gesture = {
      kind: "bend",
      id: relationshipId,
      pointer: { x: event.clientX, y: event.clientY },
      diagramStart: diagramPoint(event.clientX, event.clientY),
      startBend,
      hasMoved: false,
    };
    // Captured once the drag starts, like the other gestures: capturing on the press sent a
    // double-click to the canvas, which added a table under the line instead of resetting it.
    pointerToCaptureOnDrag = event.pointerId;
  }

  function handleNoteResizeStart(event: PointerEvent, noteId: string, handle: NoteResizeHandle) {
    event.stopPropagation();
    const note = diagram.notes.find((candidate) => candidate.id === noteId);
    if (!note || !viewport) {
      return;
    }
    gesture = {
      kind: "resize-note",
      id: noteId,
      handle,
      pointer: { x: event.clientX, y: event.clientY },
      diagramStart: diagramPoint(event.clientX, event.clientY),
      startBounds: { x: note.x, y: note.y, width: note.width, height: note.height },
      hasMoved: false,
    };
    viewport.setPointerCapture(event.pointerId);
  }

  function handleConnectionStart(event: PointerEvent, tableId: string, columnId: string) {
    event.stopPropagation();
    if (!viewport) {
      return;
    }
    const start = diagramPoint(event.clientX, event.clientY);
    gesture = { kind: "connect", source: { tableId, columnId }, start, end: start, target: null };
    viewport.setPointerCapture(event.pointerId);
  }

  function columnUnderPointer(clientX: number, clientY: number): ColumnEnd | null {
    const row = document
      .elementFromPoint(clientX, clientY)
      ?.closest<HTMLElement>("[data-column-row]");
    const tableId = row?.dataset.tableId;
    const columnId = row?.dataset.columnRow;
    return tableId && columnId ? { tableId, columnId } : null;
  }

  let lastPointer: { clientX: number; clientY: number } | null = null;
  /** The lasso's box in diagram coordinates while it is drawn. */
  const lassoRectangle = $derived.by((): Rectangle | null => {
    if (gesture?.kind !== "lasso" || !gesture.hasMoved) {
      return null;
    }
    return lassoBox(gesture.diagramStart, gesture.end);
  });
  /**
   * Snap guides (feature 18): while a table is dragged, an edge or center that comes within a
   * few pixels of another table's lines up with it, and a dashed guide shows where.
   */
  let alignmentGuides = $state<AlignmentGuide[]>([]);

  /** Lines a dragged table up with a near edge or center; otherwise it snaps to the grid. */
  function guidedPosition(table: SampleTable, x: number, y: number): Point {
    const guided = sharedGuidedPosition(
      {
        id: table.id,
        x,
        y,
        width: table.width,
        height: tableHeight(tablesById.get(table.id) ?? table, editor.areCommentsShown),
      },
      displayedTables.map((other) => ({
        id: other.id,
        x: other.x,
        y: other.y,
        width: other.width,
        height: tableHeight(other, editor.areCommentsShown),
      })),
      x,
      y,
      guideReachPixels / renderZoom,
      (value) => editor.snap(value),
    );
    alignmentGuides = guided.guides;
    return { x: guided.x, y: guided.y };
  }

  /** The tables the lasso touches, highlighted as selected while it is drawn. */
  const lassoTableIds = $derived.by((): ReadonlySet<string> => {
    const box = lassoRectangle;
    if (!box) {
      return new Set();
    }
    return tablesInLasso(
      displayedTables.map((table) => ({
        id: table.id,
        x: table.x,
        y: table.y,
        width: table.width,
        height: tableHeight(table, editor.areCommentsShown),
      })),
      box,
    );
  });
  /**
   * Moving a table, note or group captures the pointer only once the drag starts: a capture at
   * pointer down sends the click and double-click to the canvas, so the object never gets them
   * (double-click a group header to rename it, a note to write in it).
   */
  let pointerToCaptureOnDrag: number | null = null;
  let edgeScrollFrame = 0;

  function handlePointerMove(event: PointerEvent) {
    if (editor.isPresenting && editor.presentation.tool === "laser") {
      editor.presentation.moveLaser(diagramPoint(event.clientX, event.clientY), performance.now());
      fadeLaserTrail();
    }
    if (gesture && event.pointerType === "mouse" && event.buttons === 0) {
      // The button was released where the canvas did not hear it (outside the window, or
      // before a drag captured the pointer): end the gesture instead of dragging on.
      handlePointerUp();
      return;
    }
    lastPointer = { clientX: event.clientX, clientY: event.clientY };
    updateGesture(event.clientX, event.clientY);
    startEdgeScroll();
  }

  /**
   * Applies the pointer to the current gesture. Moves are measured in diagram coordinates
   * (pointer now minus pointer at the start), so the object stays under the pointer while the
   * view scrolls, zooms or the board grows.
   */
  function updateGesture(clientX: number, clientY: number) {
    if (!gesture || !viewport) {
      return;
    }
    if (gesture.kind === "connect") {
      gesture.end = diagramPoint(clientX, clientY);
      const target = columnUnderPointer(clientX, clientY);
      gesture.target = target && target.columnId !== gesture.source.columnId ? target : null;
      return;
    }
    const screenDeltaX = clientX - gesture.pointer.x;
    const screenDeltaY = clientY - gesture.pointer.y;
    if (!gesture.hasMoved && Math.hypot(screenDeltaX, screenDeltaY) < dragThreshold) {
      return;
    }
    if (pointerToCaptureOnDrag !== null) {
      viewport.setPointerCapture(pointerToCaptureOnDrag);
      pointerToCaptureOnDrag = null;
    }
    if (gesture.kind === "pan") {
      gesture.hasMoved = true;
      viewport.scrollLeft = gesture.scrollLeft - screenDeltaX;
      viewport.scrollTop = gesture.scrollTop - screenDeltaY;
      return;
    }
    const pointerNow = diagramPoint(clientX, clientY);
    const diagramDeltaX = pointerNow.x - gesture.diagramStart.x;
    const diagramDeltaY = pointerNow.y - gesture.diagramStart.y;
    if (gesture.kind === "lasso") {
      gesture.hasMoved = true;
      gesture.end = pointerNow;
      return;
    }
    if (gesture.kind === "draw") {
      gesture.hasMoved = true;
      editor.presentation.extendStroke(pointerNow);
      return;
    }
    if (gesture.kind === "erase") {
      gesture.hasMoved = true;
      if (editor.presentation.eraseAt(pointerNow, 8 / renderZoom, !gesture.hasErased)) {
        gesture.hasErased = true;
      }
      return;
    }
    if (gesture.kind === "resize-table") {
      const table = diagram.table(gesture.id);
      if (!table) {
        return;
      }
      if (!gesture.hasMoved) {
        gesture.hasMoved = true;
        diagram.recordStep("Table resized");
      }
      const minimumWidth = tableMinimumWidthFor(table);
      const startRight = gesture.start.x + gesture.start.width;
      if (gesture.edge === "right") {
        const right = editor.snap(startRight + diagramDeltaX);
        diagram.sizeTable(
          table.id,
          gesture.start.x,
          Math.max(minimumWidth, right - gesture.start.x),
        );
      } else {
        const left = Math.min(
          editor.snap(gesture.start.x + diagramDeltaX),
          startRight - minimumWidth,
        );
        diagram.sizeTable(table.id, left, startRight - left);
      }
      return;
    }
    if (gesture.kind === "reroute") {
      const relationshipId = gesture.id;
      const line = relationshipLines.find(
        (candidate) => candidate.relationship.id === relationshipId,
      );
      if (!line) {
        return;
      }
      if (!gesture.hasMoved) {
        gesture.hasMoved = true;
        diagram.recordStep("Relationship line moved");
      }
      const target = {
        x: editor.snap(gesture.handleStart.x + diagramDeltaX),
        y: editor.snap(gesture.handleStart.y + diagramDeltaY),
      };
      const route =
        "segment" in gesture.handle
          ? routeWithSegmentMoved(gesture.startRoute, gesture.handle.segment, target, line.ends)
          : routeWithCornerMoved(gesture.startRoute, gesture.handle.corner, target, line.ends);
      diagram.placeRelationshipRoute(gesture.id, route);
      return;
    }
    if (gesture.kind === "bend") {
      if (!gesture.hasMoved) {
        gesture.hasMoved = true;
        diagram.recordStep("Relationship line moved");
      }
      diagram.bendRelationship(gesture.id, {
        x: editor.snap(gesture.startBend.x + diagramDeltaX),
        y: editor.snap(gesture.startBend.y + diagramDeltaY),
      });
      return;
    }
    if (gesture.kind === "resize-note") {
      if (!gesture.hasMoved) {
        gesture.hasMoved = true;
        diagram.recordStep("Note resized");
      }
      diagram.sizeNote(
        gesture.id,
        resizedNoteBounds(
          gesture.startBounds,
          gesture.handle,
          diagramDeltaX,
          diagramDeltaY,
          (value) => editor.snap(value),
        ),
      );
      return;
    }
    if (!gesture.hasMoved) {
      gesture.hasMoved = true;
      diagram.recordStep(
        gesture.kind === "move-group"
          ? "Group moved"
          : gesture.kind === "move-tables"
            ? `${gesture.starts.size} tables moved`
            : gesture.kind === "move-note"
              ? "Note moved"
              : "Table moved",
      );
    }
    if (gesture.kind === "move-table") {
      const table = diagram.table(gesture.id);
      const guided = table
        ? guidedPosition(table, gesture.start.x + diagramDeltaX, gesture.start.y + diagramDeltaY)
        : { x: gesture.start.x, y: gesture.start.y };
      diagram.placeTable(gesture.id, guided.x, guided.y);
    } else if (gesture.kind === "move-note") {
      diagram.placeNote(
        gesture.id,
        editor.snap(gesture.start.x + diagramDeltaX),
        editor.snap(gesture.start.y + diagramDeltaY),
      );
    } else if (gesture.kind === "move-group" || gesture.kind === "move-tables") {
      for (const [tableId, start] of gesture.starts) {
        diagram.placeTable(
          tableId,
          editor.snap(start.x + diagramDeltaX),
          editor.snap(start.y + diagramDeltaY),
        );
      }
    }
  }

  /** While dragging near an edge of the view, scroll that way so objects go anywhere. */
  function startEdgeScroll() {
    if (edgeScrollFrame !== 0) {
      return;
    }
    const step = () => {
      edgeScrollFrame = 0;
      const isDragging =
        gesture !== null &&
        gesture.kind !== "pan" &&
        (gesture.kind === "connect" || gesture.hasMoved);
      if (!viewport || !lastPointer || !isDragging) {
        return;
      }
      const { horizontal, vertical } = edgeScrollDirection(
        lastPointer,
        viewport.getBoundingClientRect(),
      );
      if (horizontal === 0 && vertical === 0) {
        return;
      }
      viewport.scrollLeft += horizontal * edgeScrollSpeed;
      viewport.scrollTop += vertical * edgeScrollSpeed;
      updateGesture(lastPointer.clientX, lastPointer.clientY);
      edgeScrollFrame = requestAnimationFrame(step);
    };
    edgeScrollFrame = requestAnimationFrame(step);
  }

  function handlePointerUp() {
    const finishedGesture = gesture;
    alignmentGuides = [];
    // Read before the gesture ends, since the lasso's tables follow the gesture.
    const lassoSelection = [...lassoTableIds];
    gesture = null;
    pointerToCaptureOnDrag = null;
    lastPointer = null;
    cancelAnimationFrame(edgeScrollFrame);
    edgeScrollFrame = 0;
    if (!finishedGesture) {
      return;
    }
    if (finishedGesture.kind === "connect") {
      if (finishedGesture.target) {
        const isLinked = diagram.linkColumns(finishedGesture.source, finishedGesture.target);
        if (isLinked) {
          toast(diagram.announcement);
        } else {
          toast(messages.alreadyLinked);
        }
      }
      return;
    }
    if (finishedGesture.kind === "draw") {
      editor.presentation.finishStroke();
    } else if (finishedGesture.kind === "pan" && !finishedGesture.hasMoved) {
      editor.select(null);
    } else if (finishedGesture.kind === "move-tables" && !finishedGesture.hasMoved) {
      selectTableForEditing(finishedGesture.id);
    } else if (finishedGesture.kind === "lasso" && finishedGesture.hasMoved) {
      editor.selectTables(lassoSelection);
    } else if (finishedGesture.kind === "reroute" && finishedGesture.hasMoved) {
      const line = relationshipLines.find(
        (candidate) => candidate.relationship.id === finishedGesture.id,
      );
      if (line) {
        diagram.placeRelationshipRoute(
          line.relationship.id,
          normalizedRoute(line.route, line.ends),
        );
      }
    }
  }

  function handleBackgroundDoubleClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (
      target.closest(
        "[data-table-node], [data-note-node], [data-canvas-control], [data-group-region] [role=button]",
      )
    ) {
      return;
    }
    const point = diagramPoint(event.clientX, event.clientY);
    addTableAt(editor, diagram, point.x - 120, point.y - 20);
  }

  function trackSpaceKey(event: KeyboardEvent, isDown: boolean) {
    const target = event.target as HTMLElement;
    if (
      event.code !== "Space" ||
      ["INPUT", "TEXTAREA"].includes(target.tagName) ||
      target.isContentEditable
    ) {
      return;
    }
    if (target.closest("[role=button], button")) {
      return;
    }
    if (isDown) {
      event.preventDefault();
    }
    isSpaceHeld = isDown;
  }

  // --- Tab between tables (TH-04.2): reading order, as on the real canvas ---

  /**
   * The page's keydown (capture), so Tab into the tables from any stop before or after them
   * starts at the first (or last) table in reading order. A region itself keeps its own Tab
   * (TH-04.5); Enter and Space are the card's own (`table-node.svelte`).
   */
  function handleTableKeys(event: KeyboardEvent) {
    // Behind compare mode (VH-05.4) every key is for the canvas in front.
    if (canvasSection?.closest("[inert]")) {
      return;
    }
    if (event.target instanceof Element && event.target.matches("[data-editor-region]")) {
      return;
    }
    const step = tableKeyStep(event, {
      tableStopOf: (element) => element.closest<HTMLElement>("[data-table-node]"),
      tableIdOf: (tableStop) => tableStop.dataset.tableNode ?? "",
      tabOrder: () => canvasTabOrder(diagram.tables, canvasTabRowTolerance),
    });
    if (step?.kind === "focus-table") {
      event.preventDefault();
      focusTableCard(step.tableId);
    } else if (step?.kind === "focus-element") {
      event.preventDefault();
      step.element.focus();
    }
  }

  /** Focuses a table's card, first bringing it to the middle of the view as Locate does. */
  function focusTableCard(tableId: string) {
    const table = tablesById.get(tableId);
    const tableCard = canvasSection?.querySelector<HTMLElement>(
      `[data-table-node="${CSS.escape(tableId)}"]`,
    );
    if (!table || !tableCard) {
      return;
    }
    const height = tableHeight(table, editor.areCommentsShown);
    const isInView =
      table.x >= viewRectangle.x &&
      table.y >= viewRectangle.y &&
      table.x + table.width <= viewRectangle.x + viewRectangle.width &&
      table.y + height <= viewRectangle.y + viewRectangle.height;
    if (!isInView) {
      centerOn(table.x + table.width / 2, table.y + height / 2, true);
    }
    tableCard.focus({ preventScroll: true });
  }

  const toolbarButton =
    "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40";
</script>

<svelte:document onkeydowncapture={handleTableKeys} />

<svelte:window
  onkeydown={(event) => trackSpaceKey(event, true)}
  onkeyup={(event) => trackSpaceKey(event, false)}
/>

<!-- The region takes Tab only while F6 or Escape has focused it (TH-04.5). -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
  bind:this={canvasSection}
  aria-label={messages.canvasLabel}
  aria-describedby="canvas-help"
  data-editor-region="canvas"
  class="relative min-h-0 min-w-0 flex-1 bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
  onkeydown={leaveRegionOnTab}
>
  <!-- Read with the region (TH-04.5), as on the real canvas. -->
  <p id="canvas-help" class="sr-only">{messages.canvas.help}</p>
  <!-- The grid (CV-02.3): the blueprint lines scroll with the board as its background; the
       shared dot grid, which scales with zoom, lies behind the view. -->
  {#if editor.gridStyle === "dots"}
    <DotGrid
      zoom={renderZoom}
      originX={-boardOrigin.x * renderZoom - scrollOffset.left}
      originY={-boardOrigin.y * renderZoom - scrollOffset.top}
    />
  {/if}
  <div
    bind:this={viewport}
    class="{editor.gridStyle === 'lines'
      ? 'blueprint-grid'
      : ''} h-full w-full overflow-auto bg-local {editor.tool === 'pan' || isSpaceHeld
      ? 'cursor-grab'
      : 'cursor-default'} {gesture?.kind === 'pan' && gesture.hasMoved
      ? 'cursor-grabbing!'
      : ''} {gesture?.kind === 'connect' ? 'cursor-crosshair!' : ''} {presentationCursor}"
    onpointerdowncapture={handlePresentationPointerDown}
    ondblclickcapture={(event) => {
      if (!editor.isPresenting) {
        return;
      }
      event.stopPropagation();
      if ((event.target as HTMLElement).closest("[data-text-draft]")) {
        return;
      }
      // Double-clicking a text opens it for editing, whatever the tool.
      const existingText = editor.presentation.textAt(diagramPoint(event.clientX, event.clientY));
      if (existingText && textDraft?.strokeId !== existingText.id) {
        textDraft = null;
        editTextStroke(existingText);
      }
    }}
    onpointerdown={handleBackgroundPointerDown}
    oncontextmenu={handleContextMenu}
    onpointermove={handlePointerMove}
    onpointerup={handlePointerUp}
    onpointercancel={handlePointerUp}
    ondblclick={handleBackgroundDoubleClick}
    onscroll={updateViewRectangle}
    role="presentation"
  >
    <div
      class="relative"
      style="width: {boardWidth * renderZoom}px; height: {boardHeight * renderZoom}px;"
    >
      <div
        class="absolute top-0 left-0 origin-top-left"
        style="width: {boardWidth}px; height: {boardHeight}px; transform: scale({renderZoom});"
      >
        <div
          bind:this={diagramLayer}
          class="absolute"
          style="left: {-boardOrigin.x}px; top: {-boardOrigin.y}px;"
        >
          {#each groupRegions as groupRegionItem (groupRegionItem.id)}
            <GroupRegion
              id={groupRegionItem.group.id}
              name={groupRegionItem.group.name}
              color="var(--table-{groupRegionItem.group.color})"
              colorName={groupRegionItem.group.color}
              colors={groupColorChoices}
              width={groupRegionItem.region.width}
              class="absolute"
              style="left: {groupRegionItem.region.x}px; top: {groupRegionItem.region
                .y}px; width: {groupRegionItem.region.width}px; height: {groupRegionItem.region
                .height}px;"
              tableCount={groupRegionItem.tableCount}
              isSelected={editor.isSelected("group", groupRegionItem.id)}
              zoom={renderZoom}
              startRenaming={editor.groupToRename === groupRegionItem.id}
              isEditable={diagram.isSchemaEditable}
              isToolbarShown={editor.isGroupToolbarShown}
              onHeaderPointerDown={handleGroupPointerDown}
              onRename={(groupId, name) => diagram.renameGroup(groupId, name)}
              onRenamingStarted={() => (editor.groupToRename = null)}
              onToggleToolbar={() => editor.toggleGroupToolbar()}
              onColorChange={(groupId, color) =>
                diagram.setGroupColor(groupId, color as GroupColorName)}
              onDelete={(groupId) => {
                diagram.deleteGroup(groupId);
                editor.select(null);
              }}
            />
          {/each}

          <svg class="absolute top-0 left-0 overflow-visible" width="1" height="1" fill="none">
            {#each relationshipLines as line (line.relationship.id)}
              <RelationshipLine
                path={line.path}
                fromEnd={line.manyEnd}
                toEnd={line.oneEnd}
                ends={relationshipEnds(
                  line.relationship.kind,
                  Boolean(line.relationship.fromOptional),
                  Boolean(line.relationship.toOptional),
                )}
                notation={diagram.settings.relationshipStyle}
                isSelected={line.isSelected}
                isHighlighted={line.isHighlighted}
                isDimmed={dimmedTableIds.has(line.relationship.fromTableId) ||
                  dimmedTableIds.has(line.relationship.toTableId)}
                isFlowReversed={Boolean(line.relationship.isFlowReversed)}
                color={lineColorOf(line.relationship)}
              >
                {#snippet hitArea()}
                  <path
                    d={line.path}
                    stroke="transparent"
                    stroke-width="12"
                    class="pointer-events-auto {line.isSelected ? 'cursor-move' : 'cursor-pointer'}"
                    role="presentation"
                    data-relationship-hit={line.relationship.id}
                    onpointerdown={(event) => startBend(event, line.relationship.id, false)}
                    onpointermove={(event) => {
                      if (!gesture && !editor.isPresenting) {
                        hoveredLine = {
                          relationshipId: line.relationship.id,
                          clientX: event.clientX,
                          clientY: event.clientY,
                        };
                      }
                    }}
                    onpointerleave={() => (hoveredLine = null)}
                    ondblclick={(event) => {
                      event.stopPropagation();
                      diagram.resetRelationshipBend(line.relationship.id);
                    }}
                  />
                {/snippet}
              </RelationshipLine>
            {/each}
            {#if gesture?.kind === "connect"}
              <path
                d="M{gesture.start.x} {gesture.start.y} L{gesture.end.x} {gesture.end.y}"
                class="pointer-events-none stroke-blueprint"
                stroke-width="2"
                stroke-dasharray="6 5"
              />
              <circle
                cx={gesture.end.x}
                cy={gesture.end.y}
                r="4"
                class="pointer-events-none fill-blueprint"
              />
            {/if}
          </svg>

          {#if editor.lineLabels !== "none"}
            <!-- Line labels (feature 32): the kind or the constraint name, by the line's middle. -->
            {#each relationshipLines as line (line.relationship.id)}
              <LineLabel
                relationshipId={line.relationship.id}
                text={lineLabelOf(line.relationship)}
                x={line.middle.x}
                y={line.middle.y}
                isDimmed={dimmedTableIds.has(line.relationship.fromTableId) ||
                  dimmedTableIds.has(line.relationship.toTableId)}
                color={lineColorOf(line.relationship)}
              />
            {/each}
          {/if}

          {#each displayedTables as table (table.id)}
            <TableNode
              {table}
              schemaName={diagram.schemaNameOf(table)}
              isDimmed={dimmedTableIds.has(table.id)}
              issueCount={issueCountByTable[table.id] ?? 0}
              onIssueClick={() => editor.showRightPanelTab("issues")}
              onToggleLocked={(tableId) => {
                const lockedTable = diagram.table(tableId);
                diagram.setTablesLocked([tableId], !lockedTable?.isLocked);
              }}
              foreignKeyColumnIds={diagram.foreignKeyColumnIds}
              relationshipCount={relationshipCountOf(table.id)}
              isSelected={editor.isTableSelected(table.id) || lassoTableIds.has(table.id)}
              isConnecting={gesture?.kind === "connect"}
              connectionTargetColumnId={gesture?.kind === "connect"
                ? (gesture.target?.columnId ?? null)
                : null}
              {highlightedColumnIds}
              selectedColumnId={editor.selectedColumnId}
              showsComments={editor.areCommentsShown}
              zoom={renderZoom}
              onNodePointerDown={handleTablePointerDown}
              onConnectionStart={handleConnectionStart}
              onColumnDoubleClick={(tableId, columnId) => editor.editColumn(tableId, columnId)}
              onTableDoubleClick={(tableId) => editor.revealTableInList(tableId)}
              onResizeStart={handleTableResizeStart}
              enumValuesOf={(column) => diagram.enumValuesOf(column)}
              isMysql={diagram.dialect === "mysql"}
              onToggleCollapsed={(tableId) => {
                const table = diagram.table(tableId);
                diagram.setTablesCollapsed([tableId], !table?.isCollapsed);
              }}
              onFitWidth={fitTableWidth}
              onSelectWithKeyboard={(tableId) => {
                editor.selectTable(tableId);
                editor.showLeftPanelTab("tables");
              }}
              onToggleWithKeyboard={(tableId) => editor.toggleTableSelection(tableId)}
            />
          {/each}

          {#each diagram.notes as note (note.id)}
            <StickyNote
              id={note.id}
              text={note.text}
              colorName={note.color}
              fontSize={note.fontSize}
              box={note}
              class="absolute"
              style="left: {note.x}px; top: {note.y}px; width: {note.width}px; height: {note.height}px;"
              isSelected={editor.isSelected("note", note.id)}
              startEditing={editor.noteToEdit === note.id}
              isSchemaEditable={diagram.isSchemaEditable}
              zoom={renderZoom}
              isToolbarShown={editor.isNoteToolbarShown}
              onToggleToolbar={() => editor.toggleNoteToolbar()}
              onNodePointerDown={handleNotePointerDown}
              onResizeStart={handleNoteResizeStart}
              onColorChange={(noteId, color) => diagram.setNoteColor(noteId, color)}
              onFontSizeChange={(noteId, fontSize) => diagram.setNoteFontSize(noteId, fontSize)}
              onDelete={(noteId) => {
                diagram.deleteNote(noteId);
                editor.select(null);
              }}
              onTextChange={(noteId, text) => diagram.setNoteText(noteId, text)}
              onEditingDone={() => (editor.noteToEdit = null)}
              onSelectWithKeyboard={(noteId) => editor.select({ kind: "note", id: noteId })}
            />
          {/each}

          {#if editor.isPresenting}
            <PresentationLayer
              strokes={editor.presentation.strokes}
              draftStroke={editor.presentation.draftStroke}
              laserTrail={editor.presentation.laserTrail}
              zoom={renderZoom}
              now={laserClock}
              editingStrokeId={textDraft?.strokeId ?? null}
              laserColor={editor.presentation.color}
              laserSize={editor.presentation.size}
            />
            {#if textDraft}
              <PresentationTextField
                draft={textDraft}
                zoom={renderZoom}
                onInput={(text) => {
                  if (textDraft) {
                    textDraft.text = text;
                  }
                }}
                onSave={saveTextDraft}
                onCancel={() => (textDraft = null)}
                bind:field={textDraftField}
              />
            {/if}
          {/if}

          <SelectionOverlays guides={alignmentGuides} lasso={lassoRectangle} zoom={renderZoom} />

          {#if selectedRelationshipLine && selectedLineHandles}
            <!-- Handles on every segment and corner of the selected line (pointer only). A
                 segment slides sideways; a corner moves both of its segments. -->
            <RouteHandles
              segments={selectedLineHandles.segments}
              corners={selectedLineHandles.corners}
              zoom={renderZoom}
              onSegmentPointerDown={startReroute}
              onCornerPointerDown={startReroute}
            />
          {/if}

          {#if selectedRelationshipLine && !selectedRelationshipLine.isManual}
            {@const middle = selectedRelationshipLine.middle}
            <!-- The grip moves the line's bend point in any direction (RL-09.2); pointer only,
                 like the line itself. The relationship popup sits beside it. -->
            <span
              aria-hidden="true"
              data-canvas-control
              title={messages.moveRelationshipLine}
              class="absolute z-20 flex size-4 -translate-x-1/2 -translate-y-1/2 cursor-move items-center justify-center rounded-full border-2 border-blueprint bg-card shadow-md ring-4 ring-blueprint/15 hover:scale-125"
              style="left: {middle.x}px; top: {middle.y}px;"
              onpointerdown={(event) =>
                startBend(event, selectedRelationshipLine.relationship.id, true)}
              ondblclick={() =>
                diagram.resetRelationshipBend(selectedRelationshipLine.relationship.id)}
            >
              <span class="size-1.5 rounded-full bg-blueprint"></span>
            </span>
          {/if}
        </div>
      </div>
    </div>
  </div>

  {#if diagram.tables.length === 0 && !editor.isPresenting && !editor.areCanvasTipsHidden}
    <!-- First-run hints (feature 35): an empty canvas says how to start. -->
    <CanvasTips
      onAddTable={() => addTableAtViewCenter(editor, diagram)}
      onShowShortcuts={() => (editor.isShortcutsDialogOpen = true)}
      onHide={() => editor.hideCanvasTips()}
    />
  {/if}

  <CanvasContextMenu
    target={contextMenuTarget}
    {onShowInCode}
    onClose={() => (contextMenuTarget = null)}
    onTidyLine={(relationshipId) => {
      editor.select({ kind: "relationship", id: relationshipId });
      tidySelectedLine();
    }}
  />

  {#if hoveredLine && hoveredLineLabel && canvasSection && !gesture}
    {@const sectionBox = canvasSection.getBoundingClientRect()}
    <LineHoverTooltip
      text={hoveredLineLabel}
      left={hoveredLine.clientX - sectionBox.left}
      top={hoveredLine.clientY - sectionBox.top}
    />
  {/if}

  {#if editor.isPresenting}
    <PresentationBar drawing={editor.presentation} onStop={() => editor.stopPresenting()} />
  {:else}
    <div
      data-canvas-control
      role="toolbar"
      aria-label={messages.canvasTools}
      class="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border bg-card p-1 shadow-sm"
    >
      <button
        type="button"
        class={toolbarButton}
        title="{messages.addTable} (T)"
        disabled={!diagram.isSchemaEditable}
        onclick={() => addTableAtViewCenter(editor, diagram)}
      >
        <Table2Icon aria-hidden="true" class="size-3.5" />{messages.addTable}
      </button>
      <button
        type="button"
        class={toolbarButton}
        title="{messages.addNote} (N)"
        disabled={!diagram.isSchemaEditable}
        onclick={() => addNoteAtViewCenter(editor, diagram)}
      >
        <StickyNoteIcon aria-hidden="true" class="size-3.5" />{messages.addNote}
      </button>
      <button
        type="button"
        class={toolbarButton}
        title={messages.groupSelectedTablesHint}
        disabled={!diagram.isSchemaEditable}
        onclick={() => groupSelection(editor, diagram)}
      >
        <FolderPlusIcon aria-hidden="true" class="size-3.5" />{messages.addGroup}
      </button>
    </div>
    {#if diagram.schemaPauseReason !== null}
      <SchemaPauseNotice reason={diagram.schemaPauseReason} />
    {/if}

    <div
      class="pointer-events-none absolute right-3 bottom-3 flex flex-col items-end gap-2 group-data-[split=true]/canvas-side:left-3"
    >
      {#if editor.isMinimapOpen}
        <div class="pointer-events-auto max-lg:hidden">
          <CanvasMinimap
            bounds={minimapBounds}
            groupRegions={minimapGroupRegions}
            tables={minimapTables}
            notes={minimapNotes}
            viewRectangle={minimapFrame}
            onNavigate={(diagramX, diagramY) => centerOn(diagramX, diagramY, false)}
          />
        </div>
      {/if}
      <div class="pointer-events-auto">
        <CanvasControls />
      </div>
    </div>
  {/if}

  {#if selectedRelationshipLine && popupEnds && popupPosition}
    <RelationshipPopup
      relationship={selectedRelationshipLine.relationship}
      leftEnd={popupEnds.leftEnd}
      rightEnd={popupEnds.rightEnd}
      left={popupPosition.left}
      top={popupPosition.top}
      bottom={popupPosition.bottom}
      growsUpward={popupPosition.growsUpward}
      canTidyLine={canTidySelectedLine}
      onTidyLine={tidySelectedLine}
    />
  {/if}
</section>
