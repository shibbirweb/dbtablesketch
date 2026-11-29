<script lang="ts">
  // The canvas of the editor's design preview: tables and relationship lines on the grid, the
  // canvas tools and the zoom controls (11-ui-architecture.md, Editor layout and Canvas). Drag the
  // background to pan; click a table to select it. Svelte Flow replaces this in Phase 1.
  import FrameIcon from "@lucide/svelte/icons/frame";
  import HandIcon from "@lucide/svelte/icons/hand";
  import MaximizeIcon from "@lucide/svelte/icons/maximize";
  import MinusIcon from "@lucide/svelte/icons/minus";
  import MousePointer2Icon from "@lucide/svelte/icons/mouse-pointer-2";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import StickyNoteIcon from "@lucide/svelte/icons/sticky-note";
  import Table2Icon from "@lucide/svelte/icons/table-2";

  import { tick, untrack } from "svelte";

  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import type {
    SampleRelationship,
    SampleTable,
  } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { crowsFootPath, oneMarkPath, relationshipPath, tableHeight } from "./table-geometry.ts";
  import TableNode from "./table-node.svelte";

  type Props = { tables: SampleTable[]; relationships: SampleRelationship[] };
  let { tables, relationships }: Props = $props();

  const editor = useEditorPreviewState();
  let tool = $state<"select" | "pan">("select");
  let viewport: HTMLDivElement;
  let panStart: {
    pointerX: number;
    pointerY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null = null;

  // The board keeps the same margin on every side as the top-left table has, so a fitted diagram
  // sits in the middle of the view.
  const boardWidth = $derived(
    Math.max(...tables.map((table) => table.x + table.width)) +
      Math.min(...tables.map((table) => table.x)),
  );
  const boardHeight = $derived(
    Math.max(...tables.map((table) => table.y + tableHeight(table))) +
      Math.min(...tables.map((table) => table.y)),
  );
  const tablesById = $derived(new Map(tables.map((table) => [table.id, table])));
  const relationshipCounts = $derived(
    new Map(
      tables.map((table) => [
        table.id,
        relationships.filter(
          (relationship) =>
            relationship.fromTableId === table.id || relationship.toTableId === table.id,
        ).length,
      ]),
    ),
  );

  /** Scroll so a point on the board (at 100% zoom) sits in the middle of the view. */
  function centerOn(boardX: number, boardY: number, isSmooth: boolean) {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    viewport.scrollTo({
      left: boardX * editor.zoom - viewport.clientWidth / 2,
      top: boardY * editor.zoom - viewport.clientHeight / 2,
      behavior: isSmooth && !prefersReducedMotion ? "smooth" : "auto",
    });
  }

  // Locate (NV-02, CV-08): scroll the requested table to the middle of the view.
  $effect(() => {
    const request = editor.locateRequest;
    const table = request ? tablesById.get(request.tableId) : undefined;
    if (!table) {
      return;
    }
    untrack(() => centerOn(table.x + table.width / 2, table.y + tableHeight(table) / 2, true));
  });

  // Fit to view (CV-17): the zoom that shows every table, then the diagram in the middle. Runs
  // when the editor opens and on every request.
  $effect(() => {
    if (editor.fitToViewRequest === 0) {
      return;
    }
    untrack(async () => {
      const left = Math.min(...tables.map((table) => table.x));
      const top = Math.min(...tables.map((table) => table.y));
      const right = Math.max(...tables.map((table) => table.x + table.width));
      const bottom = Math.max(...tables.map((table) => table.y + tableHeight(table)));
      const padding = 64;
      editor.setZoom(
        Math.min(
          1,
          (viewport.clientWidth - padding) / (right - left),
          (viewport.clientHeight - padding * 1.5) / (bottom - top),
        ),
      );
      await tick();
      centerOn((left + right) / 2, (top + bottom) / 2 + 16, false);
    });
  });

  function selectTableOnCanvas(tableId: string) {
    editor.selectTable(tableId);
    if (editor.isLeftPanelOpen) {
      editor.setLeftPanelTab("inspector");
    }
  }
  const relationshipLines = $derived(
    relationships.flatMap((relationship) => {
      const fromTable = tablesById.get(relationship.fromTableId);
      const toTable = tablesById.get(relationship.toTableId);
      if (!fromTable || !toTable) {
        return [];
      }
      const line = relationshipPath(
        fromTable,
        relationship.fromColumn,
        toTable,
        relationship.toColumn,
      );
      const isHighlighted =
        editor.selectedTableId === fromTable.id || editor.selectedTableId === toTable.id;
      return [{ id: relationship.id, isHighlighted, ...line }];
    }),
  );

  function startPan(event: PointerEvent) {
    if ((event.target as HTMLElement).closest("[data-table-node], [data-canvas-control]")) {
      return;
    }
    panStart = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      scrollLeft: viewport.scrollLeft,
      scrollTop: viewport.scrollTop,
    };
    viewport.setPointerCapture(event.pointerId);
  }

  function movePan(event: PointerEvent) {
    if (!panStart) {
      return;
    }
    viewport.scrollLeft = panStart.scrollLeft - (event.clientX - panStart.pointerX);
    viewport.scrollTop = panStart.scrollTop - (event.clientY - panStart.pointerY);
  }

  function endPan(event: PointerEvent) {
    if (
      panStart &&
      Math.abs(event.clientX - panStart.pointerX) < 3 &&
      Math.abs(event.clientY - panStart.pointerY) < 3
    ) {
      editor.selectTable(null);
    }
    panStart = null;
  }

  const toolButton =
    "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground aria-pressed:bg-blueprint-soft aria-pressed:text-blueprint";
</script>

<section aria-label={messages.canvasLabel} class="relative min-h-0 min-w-0 flex-1 bg-canvas">
  <div
    bind:this={viewport}
    class="blueprint-grid flex h-full w-full overflow-auto bg-local {tool === 'pan'
      ? 'cursor-grab active:cursor-grabbing'
      : 'cursor-default'}"
    onpointerdown={startPan}
    onpointermove={movePan}
    onpointerup={endPan}
    role="presentation"
  >
    <div
      class="m-auto shrink-0"
      style="width: {boardWidth * editor.zoom}px; height: {boardHeight * editor.zoom}px;"
    >
      <div
        class="relative origin-top-left"
        style="width: {boardWidth}px; height: {boardHeight}px; transform: scale({editor.zoom});"
      >
        <svg
          class="pointer-events-none absolute inset-0"
          width={boardWidth}
          height={boardHeight}
          fill="none"
        >
          {#each relationshipLines as line (line.id)}
            <g class={line.isHighlighted ? "text-blueprint" : "text-muted-foreground/70"}>
              <path
                d={line.path}
                stroke="currentColor"
                stroke-width={line.isHighlighted ? 2 : 1.5}
              />
              <path d={crowsFootPath(line.manyEnd)} stroke="currentColor" stroke-width="1.5" />
              <path d={oneMarkPath(line.oneEnd)} stroke="currentColor" stroke-width="1.5" />
            </g>
          {/each}
        </svg>
        {#each tables as table (table.id)}
          <TableNode
            {table}
            relationshipCount={relationshipCounts.get(table.id) ?? 0}
            isSelected={editor.selectedTableId === table.id}
            onSelect={selectTableOnCanvas}
          />
        {/each}
      </div>
    </div>
  </div>

  <div
    data-canvas-control
    role="toolbar"
    aria-label={messages.canvasTools}
    class="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border bg-card p-1 shadow-sm"
  >
    <button type="button" class={toolButton}
      ><Table2Icon aria-hidden="true" class="size-3.5" />{messages.addTable}</button
    >
    <button type="button" class={toolButton}
      ><StickyNoteIcon aria-hidden="true" class="size-3.5" />{messages.addNote}</button
    >
    <button type="button" class={toolButton}
      ><FrameIcon aria-hidden="true" class="size-3.5" />{messages.addGroup}</button
    >
    <span aria-hidden="true" class="mx-1 h-4 w-px bg-border"></span>
    <button
      type="button"
      class={toolButton}
      aria-pressed={tool === "select"}
      aria-label={messages.selectTool}
      onclick={() => (tool = "select")}
    >
      <MousePointer2Icon aria-hidden="true" class="size-3.5" />
    </button>
    <button
      type="button"
      class={toolButton}
      aria-pressed={tool === "pan"}
      aria-label={messages.panTool}
      onclick={() => (tool = "pan")}
    >
      <HandIcon aria-hidden="true" class="size-3.5" />
    </button>
  </div>

  <div
    data-canvas-control
    class="absolute right-3 bottom-3 flex items-center gap-0.5 rounded-lg border bg-card p-1 font-mono text-xs shadow-sm"
  >
    <button
      type="button"
      class={toolButton}
      aria-label={messages.zoomOut}
      onclick={() => editor.zoomOut()}
    >
      <MinusIcon aria-hidden="true" class="size-3.5" />
    </button>
    <button
      type="button"
      class="w-12 rounded-md py-1 text-center hover:bg-accent"
      title={messages.resetZoom}
      onclick={() => editor.resetZoom()}
    >
      {Math.round(editor.zoom * 100)}%<span class="sr-only">{messages.zoomLevelAction}</span>
    </button>
    <button
      type="button"
      class={toolButton}
      aria-label={messages.zoomIn}
      onclick={() => editor.zoomIn()}
    >
      <PlusIcon aria-hidden="true" class="size-3.5" />
    </button>
    <button
      type="button"
      class={toolButton}
      aria-label={messages.fitToView}
      onclick={() => editor.fitToView()}
    >
      <MaximizeIcon aria-hidden="true" class="size-3.5" />
    </button>
  </div>
</section>
