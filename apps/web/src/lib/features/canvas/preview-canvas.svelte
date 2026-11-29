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
  import RouteIcon from "@lucide/svelte/icons/route";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import { tick, untrack } from "svelte";

  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import {
    addNoteAtViewCenter,
    addTableAt,
    addTableAtViewCenter,
    groupSelection,
  } from "#lib/features/design-preview/editor-actions.ts";
  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import {
    type ColumnEnd,
    usePreviewDiagram,
  } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";

  import CanvasControls from "./canvas-controls.svelte";
  import CanvasMinimap from "./canvas-minimap.svelte";
  import GroupRegion from "./group-region.svelte";
  import NoteNode from "./note-node.svelte";
  import {
    crowsFootPath,
    groupRegion,
    oneMarkPath,
    type Rectangle,
    relationshipPath,
    tableHeight,
  } from "./table-geometry.ts";
  import TableNode from "./table-node.svelte";

  type Point = { x: number; y: number };
  type Gesture =
    | { kind: "pan"; pointer: Point; scrollLeft: number; scrollTop: number; hasMoved: boolean }
    | {
        kind: "move-table" | "move-note";
        id: string;
        pointer: Point;
        start: Point;
        hasMoved: boolean;
      }
    | {
        kind: "move-group";
        id: string;
        pointer: Point;
        starts: Map<string, Point>;
        hasMoved: boolean;
      }
    | { kind: "bend"; id: string; pointer: Point; startBend: Point; hasMoved: boolean }
    | { kind: "connect"; source: ColumnEnd; start: Point; end: Point; target: ColumnEnd | null };

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();

  /** Empty board around the diagram, so it can be panned past its edges. */
  const boardPadding = 600;
  const dragThreshold = 3;

  let viewport = $state<HTMLDivElement | null>(null);
  let diagramLayer = $state<HTMLDivElement | null>(null);
  let gesture = $state<Gesture | null>(null);
  let isSpaceHeld = $state(false);
  let viewRectangle = $state<Rectangle>({ x: 0, y: 0, width: 800, height: 600 });

  const groupRegions = $derived(
    diagram.groups.flatMap((group) => {
      const memberTables = diagram.tables.filter((table) => table.groupId === group.id);
      const region = groupRegion(memberTables);
      return region
        ? [{ id: group.id, color: group.color, group, region, tableCount: memberTables.length }]
        : [];
    }),
  );

  /** Everything drawn, in diagram coordinates. */
  const contentBounds = $derived.by((): Rectangle => {
    const rectangles: Rectangle[] = [
      ...diagram.tables.map((table) => ({
        x: table.x,
        y: table.y,
        width: table.width,
        height: tableHeight(table),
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
  const minimapBounds = $derived({
    x: contentBounds.x - 60,
    y: contentBounds.y - 60,
    width: contentBounds.width + 120,
    height: contentBounds.height + 120,
  });
  const minimapViewFrame = $derived.by((): Rectangle => {
    const left = Math.max(minimapBounds.x, viewRectangle.x);
    const top = Math.max(minimapBounds.y, viewRectangle.y);
    const right = Math.min(
      minimapBounds.x + minimapBounds.width,
      viewRectangle.x + viewRectangle.width,
    );
    const bottom = Math.min(
      minimapBounds.y + minimapBounds.height,
      viewRectangle.y + viewRectangle.height,
    );
    return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
  });

  const boardWidth = $derived(contentBounds.x + contentBounds.width + boardPadding * 2);
  const boardHeight = $derived(contentBounds.y + contentBounds.height + boardPadding * 2);
  const tableRectangles = $derived(
    diagram.tables.map((table) => ({
      x: table.x,
      y: table.y,
      width: table.width,
      height: tableHeight(table),
    })),
  );
  const tablesById = $derived(new Map(diagram.tables.map((table) => [table.id, table])));

  const relationshipLines = $derived(
    diagram.relationships.flatMap((relationship) => {
      const fromTable = tablesById.get(relationship.fromTableId);
      const toTable = tablesById.get(relationship.toTableId);
      if (!fromTable || !toTable) {
        return [];
      }
      const line = relationshipPath(
        fromTable,
        relationship.fromColumnId,
        toTable,
        relationship.toColumnId,
        relationship.bend,
        tableRectangles,
      );
      const isSelected = editor.isSelected("relationship", relationship.id);
      const isHighlighted =
        isSelected ||
        editor.selectedTableId === fromTable.id ||
        editor.selectedTableId === toTable.id;
      return [{ relationship, isSelected, isHighlighted, ...line }];
    }),
  );

  const highlightedColumnIds = $derived(
    new Set(
      relationshipLines
        .filter((line) => line.isHighlighted)
        .flatMap((line) => [line.relationship.fromColumnId, line.relationship.toColumnId]),
    ),
  );

  /** How many relationships touch each table (a self-reference counts once). */
  function relationshipCountOf(tableId: string): number {
    return diagram.relationships.filter(
      (relationship) => relationship.fromTableId === tableId || relationship.toTableId === tableId,
    ).length;
  }

  const selectedRelationshipLine = $derived(relationshipLines.find((line) => line.isSelected));

  // Coordinates

  function diagramPoint(clientX: number, clientY: number): Point {
    const layerRect = diagramLayer?.getBoundingClientRect();
    if (!layerRect) {
      return { x: 0, y: 0 };
    }
    return {
      x: (clientX - layerRect.left) / editor.zoom,
      y: (clientY - layerRect.top) / editor.zoom,
    };
  }

  /** Scroll so a diagram point sits in the middle of the view. */
  function centerOn(diagramX: number, diagramY: number, isSmooth: boolean) {
    if (!viewport) {
      return;
    }
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    viewport.scrollTo({
      left: (diagramX + boardPadding) * editor.zoom - viewport.clientWidth / 2,
      top: (diagramY + boardPadding) * editor.zoom - viewport.clientHeight / 2,
      behavior: isSmooth && !prefersReducedMotion ? "smooth" : "auto",
    });
  }

  function updateViewRectangle() {
    if (!viewport) {
      return;
    }
    viewRectangle = {
      x: viewport.scrollLeft / editor.zoom - boardPadding,
      y: viewport.scrollTop / editor.zoom - boardPadding,
      width: viewport.clientWidth / editor.zoom,
      height: viewport.clientHeight / editor.zoom,
    };
    editor.viewCenter = {
      x: viewRectangle.x + viewRectangle.width / 2,
      y: viewRectangle.y + viewRectangle.height / 2,
    };
  }

  // Zooming keeps the middle of the view in place.
  let previousZoom = 1;
  $effect(() => {
    const zoom = editor.zoom;
    untrack(async () => {
      if (!viewport || zoom === previousZoom) {
        return;
      }
      const center = { ...editor.viewCenter };
      previousZoom = zoom;
      await tick();
      centerOn(center.x, center.y, false);
      updateViewRectangle();
    });
  });

  $effect(() => {
    if (!viewport) {
      return;
    }
    const resizeObserver = new ResizeObserver(() => updateViewRectangle());
    resizeObserver.observe(viewport);
    return () => resizeObserver.disconnect();
  });

  // Locate (NV-02, CV-08): scroll the requested table to the middle of the view.
  $effect(() => {
    const request = editor.locateRequest;
    const table = request ? tablesById.get(request.tableId) : undefined;
    if (!table) {
      return;
    }
    untrack(() => centerOn(table.x + table.width / 2, table.y + tableHeight(table) / 2, true));
  });

  // Fit to view (CV-17): the zoom that shows everything with a margin, then the diagram in the
  // middle. Runs when the editor opens and on every request.
  $effect(() => {
    if (editor.fitToViewRequest === 0 || !viewport) {
      return;
    }
    untrack(async () => {
      if (!viewport) {
        return;
      }
      const margin = 80;
      // Never below 45%, so names stay readable on small screens; the rest is a pan away.
      editor.setZoom(
        Math.min(
          1,
          Math.max(
            0.45,
            Math.min(
              (viewport.clientWidth - margin) / contentBounds.width,
              (viewport.clientHeight - margin * 1.6) / contentBounds.height,
            ),
          ),
        ),
      );
      previousZoom = editor.zoom;
      await tick();
      centerOn(
        contentBounds.x + contentBounds.width / 2,
        contentBounds.y + contentBounds.height / 2 + 24,
        false,
      );
      updateViewRectangle();
    });
  });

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

  function handleBackgroundPointerDown(event: PointerEvent) {
    if ((event.target as HTMLElement).closest("[data-canvas-control]")) {
      return;
    }
    startPan(event);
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
    editor.selectTable(tableId);
    if (editor.isLeftPanelOpen) {
      editor.setLeftPanelTab("tables");
    }
    gesture = {
      kind: "move-table",
      id: tableId,
      pointer: { x: event.clientX, y: event.clientY },
      start: { x: table.x, y: table.y },
      hasMoved: false,
    };
    viewport.setPointerCapture(event.pointerId);
  }

  function handleNotePointerDown(event: PointerEvent, noteId: string) {
    event.stopPropagation();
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
      start: { x: note.x, y: note.y },
      hasMoved: false,
    };
    viewport.setPointerCapture(event.pointerId);
  }

  function handleGroupPointerDown(event: PointerEvent, groupId: string) {
    event.stopPropagation();
    if (isPanGesture(event)) {
      startPan(event);
      return;
    }
    if (!viewport) {
      return;
    }
    editor.select({ kind: "group", id: groupId });
    const starts = new Map(
      diagram.tables
        .filter((table) => table.groupId === groupId)
        .map((table) => [table.id, { x: table.x, y: table.y }]),
    );
    gesture = {
      kind: "move-group",
      id: groupId,
      pointer: { x: event.clientX, y: event.clientY },
      starts,
      hasMoved: false,
    };
    viewport.setPointerCapture(event.pointerId);
  }

  /** Selects a line and starts dragging its middle segment; a click without moving only selects. */
  /**
   * Selects a line and starts moving its bend point; a click without moving only selects. From
   * the grip the point follows the pointer; from anywhere else on the line the point starts
   * where the line was grabbed, so the line is pulled from there.
   */
  function startBend(event: PointerEvent, relationshipId: string, isFromGrip: boolean) {
    event.stopPropagation();
    if (!viewport) {
      return;
    }
    editor.select({ kind: "relationship", id: relationshipId });
    const relationship = diagram.relationships.find((candidate) => candidate.id === relationshipId);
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
      startBend,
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

  function handlePointerMove(event: PointerEvent) {
    if (!gesture || !viewport) {
      return;
    }
    if (gesture.kind === "connect") {
      gesture.end = diagramPoint(event.clientX, event.clientY);
      const target = columnUnderPointer(event.clientX, event.clientY);
      gesture.target = target && target.columnId !== gesture.source.columnId ? target : null;
      return;
    }
    const deltaX = event.clientX - gesture.pointer.x;
    const deltaY = event.clientY - gesture.pointer.y;
    if (!gesture.hasMoved && Math.hypot(deltaX, deltaY) < dragThreshold) {
      return;
    }
    if (gesture.kind === "pan") {
      gesture.hasMoved = true;
      viewport.scrollLeft = gesture.scrollLeft - deltaX;
      viewport.scrollTop = gesture.scrollTop - deltaY;
      return;
    }
    if (gesture.kind === "bend") {
      if (!gesture.hasMoved) {
        gesture.hasMoved = true;
        diagram.recordStep("Relationship line moved");
      }
      diagram.bendRelationship(gesture.id, {
        x: editor.snap(gesture.startBend.x + deltaX / editor.zoom),
        y: editor.snap(gesture.startBend.y + deltaY / editor.zoom),
      });
      return;
    }
    if (!gesture.hasMoved) {
      gesture.hasMoved = true;
      diagram.recordStep(
        gesture.kind === "move-group"
          ? "Group moved"
          : gesture.kind === "move-note"
            ? "Note moved"
            : "Table moved",
      );
    }
    const diagramDeltaX = deltaX / editor.zoom;
    const diagramDeltaY = deltaY / editor.zoom;
    if (gesture.kind === "move-table") {
      diagram.placeTable(
        gesture.id,
        editor.snap(gesture.start.x + diagramDeltaX),
        editor.snap(gesture.start.y + diagramDeltaY),
      );
    } else if (gesture.kind === "move-note") {
      diagram.placeNote(
        gesture.id,
        editor.snap(gesture.start.x + diagramDeltaX),
        editor.snap(gesture.start.y + diagramDeltaY),
      );
    } else if (gesture.kind === "move-group") {
      for (const [tableId, start] of gesture.starts) {
        diagram.placeTable(
          tableId,
          editor.snap(start.x + diagramDeltaX),
          editor.snap(start.y + diagramDeltaY),
        );
      }
    }
  }

  function handlePointerUp() {
    const finishedGesture = gesture;
    gesture = null;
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
    if (finishedGesture.kind === "pan" && !finishedGesture.hasMoved) {
      editor.select(null);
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

  const toolbarButton =
    "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
</script>

<svelte:window
  onkeydown={(event) => trackSpaceKey(event, true)}
  onkeyup={(event) => trackSpaceKey(event, false)}
/>

<section aria-label={messages.canvasLabel} class="relative min-h-0 min-w-0 flex-1 bg-canvas">
  <div
    bind:this={viewport}
    class="blueprint-grid h-full w-full overflow-auto bg-local {editor.tool === 'pan' || isSpaceHeld
      ? 'cursor-grab'
      : 'cursor-default'} {gesture?.kind === 'pan' && gesture.hasMoved
      ? 'cursor-grabbing!'
      : ''} {gesture?.kind === 'connect' ? 'cursor-crosshair!' : ''}"
    onpointerdown={handleBackgroundPointerDown}
    onpointermove={handlePointerMove}
    onpointerup={handlePointerUp}
    onpointercancel={handlePointerUp}
    ondblclick={handleBackgroundDoubleClick}
    onscroll={updateViewRectangle}
    role="presentation"
  >
    <div
      class="relative"
      style="width: {boardWidth * editor.zoom}px; height: {boardHeight * editor.zoom}px;"
    >
      <div
        class="absolute top-0 left-0 origin-top-left"
        style="width: {boardWidth}px; height: {boardHeight}px; transform: scale({editor.zoom});"
      >
        <div
          bind:this={diagramLayer}
          class="absolute"
          style="left: {boardPadding}px; top: {boardPadding}px;"
        >
          {#each groupRegions as groupRegionItem (groupRegionItem.id)}
            <GroupRegion
              group={groupRegionItem.group}
              region={groupRegionItem.region}
              tableCount={groupRegionItem.tableCount}
              isSelected={editor.isSelected("group", groupRegionItem.id)}
              onHeaderPointerDown={handleGroupPointerDown}
              onRename={(groupId, name) => diagram.renameGroup(groupId, name)}
            />
          {/each}

          <svg class="absolute top-0 left-0 overflow-visible" width="1" height="1" fill="none">
            {#each relationshipLines as line (line.relationship.id)}
              <g class={line.isHighlighted ? "text-blueprint" : "text-muted-foreground/70"}>
                <path
                  d={line.path}
                  stroke="transparent"
                  stroke-width="12"
                  class="pointer-events-auto {line.isSelected ? 'cursor-move' : 'cursor-pointer'}"
                  role="presentation"
                  onpointerdown={(event) => startBend(event, line.relationship.id, false)}
                  ondblclick={(event) => {
                    event.stopPropagation();
                    diagram.resetRelationshipBend(line.relationship.id);
                  }}
                />
                <path
                  d={line.path}
                  stroke="currentColor"
                  stroke-width={line.isHighlighted ? 2 : 1.5}
                  class="pointer-events-none {line.isSelected ? 'relationship-line-selected' : ''}"
                />
                <path
                  d={crowsFootPath(line.manyEnd)}
                  stroke="currentColor"
                  stroke-width="1.5"
                  class="pointer-events-none"
                />
                <path
                  d={oneMarkPath(line.oneEnd)}
                  stroke="currentColor"
                  stroke-width="1.5"
                  class="pointer-events-none"
                />
              </g>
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

          {#each diagram.tables as table (table.id)}
            <TableNode
              {table}
              foreignKeyColumnIds={diagram.foreignKeyColumnIds}
              relationshipCount={relationshipCountOf(table.id)}
              isSelected={editor.selectedTableId === table.id}
              isConnecting={gesture?.kind === "connect"}
              connectionTargetColumnId={gesture?.kind === "connect"
                ? (gesture.target?.columnId ?? null)
                : null}
              {highlightedColumnIds}
              onNodePointerDown={handleTablePointerDown}
              onConnectionStart={handleConnectionStart}
              onColumnDoubleClick={(tableId, columnId) => editor.editColumn(tableId, columnId)}
              onSelectWithKeyboard={(tableId) => {
                editor.selectTable(tableId);
                editor.showLeftPanelTab("tables");
              }}
            />
          {/each}

          {#each diagram.notes as note (note.id)}
            <NoteNode
              {note}
              isSelected={editor.isSelected("note", note.id)}
              startEditing={editor.noteToEdit === note.id}
              onNodePointerDown={handleNotePointerDown}
              onTextChange={(noteId, text) => diagram.setNoteText(noteId, text)}
              onEditingDone={() => (editor.noteToEdit = null)}
            />
          {/each}

          {#if selectedRelationshipLine}
            {@const middle = selectedRelationshipLine.middle}
            <!-- The grip moves the line's bend point in any direction (RL-09.2); pointer only,
                 like the line itself. The toolbar sits beside it. -->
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
            <div
              data-canvas-control
              class="absolute z-20 flex -translate-y-1/2 items-center gap-0.5 rounded-md border bg-card p-0.5 whitespace-nowrap shadow-md"
              style="left: {middle.x + 16}px; top: {middle.y}px;"
              onpointerdown={(event) => event.stopPropagation()}
              role="toolbar"
              aria-label={messages.relationshipTools}
              tabindex="-1"
            >
              {#if selectedRelationshipLine.relationship.bend}
                <button
                  type="button"
                  class="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                  onclick={() =>
                    diagram.resetRelationshipBend(selectedRelationshipLine.relationship.id)}
                >
                  <RouteIcon aria-hidden="true" class="size-3.5" />{messages.resetRelationshipLine}
                </button>
              {/if}
              <button
                type="button"
                class="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs text-destructive hover:bg-destructive/10"
                onclick={() => {
                  diagram.deleteRelationship(selectedRelationshipLine.relationship.id);
                  editor.select(null);
                }}
              >
                <Trash2Icon aria-hidden="true" class="size-3.5" />{messages.deleteRelationship}
              </button>
            </div>
          {/if}
        </div>
      </div>
    </div>
  </div>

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
      onclick={() => addTableAtViewCenter(editor, diagram)}
    >
      <Table2Icon aria-hidden="true" class="size-3.5" />{messages.addTable}
    </button>
    <button
      type="button"
      class={toolbarButton}
      title="{messages.addNote} (N)"
      onclick={() => addNoteAtViewCenter(editor, diagram)}
    >
      <StickyNoteIcon aria-hidden="true" class="size-3.5" />{messages.addNote}
    </button>
    <button
      type="button"
      class={toolbarButton}
      title={messages.groupHint}
      onclick={() => groupSelection(editor, diagram)}
    >
      <FolderPlusIcon aria-hidden="true" class="size-3.5" />{messages.addGroup}
    </button>
  </div>

  <div class="pointer-events-none absolute right-3 bottom-3 flex flex-col items-end gap-2">
    {#if editor.isMinimapOpen}
      <div class="pointer-events-auto max-lg:hidden">
        <CanvasMinimap
          bounds={minimapBounds}
          tables={diagram.tables}
          {groupRegions}
          notes={diagram.notes}
          viewRectangle={minimapViewFrame}
          onNavigate={(diagramX, diagramY) => centerOn(diagramX, diagramY, false)}
        />
      </div>
    {/if}
    <div class="pointer-events-auto">
      <CanvasControls />
    </div>
  </div>
</section>
