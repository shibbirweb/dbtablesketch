<script lang="ts">
  // A table at the full (`table`) and keys (`table-keys`) levels of detail (11-ui-architecture.md,
  // Nodes and edges): the shared table card (`canvas-ui/table-card`, the design preview's card,
  // CV-19) with the core's render data. At the keys level only key columns are drawn, like the
  // preview's Keys only display (owner, 2026-12-02). At the full level every row has a
  // connection dot on each side (Svelte Flow handles drawn as the preview's round dots, 10px on
  // screen at any zoom, CV-19.1), shown on hover, on the selected table and while a relationship
  // is drawn; dragging from one draws a relationship (RL-01). The table handles at the header
  // only anchor lines and are never shown. A selected, editable table resizes its width from its
  // corner marks and its header's side edges, as the preview does (TB-11.3; the rows' edges keep
  // the dots), and a double-click there fits the width (TB-11.4). Double-clicking the table
  // opens it in the Tables list, as the design preview does (NV-02.3).
  import { Handle, Position, type NodeProps } from "@xyflow/svelte";

  import TableCard from "#lib/features/canvas-ui/table-card/table-card.svelte";
  import type { TableCardColumn } from "#lib/features/canvas-ui/table-card/table-card-model.ts";
  import {
    tableMinimumWidthFor,
    type ResizeEdge,
  } from "#lib/features/canvas-ui/table-card/table-width.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";

  import { useCanvasState } from "../canvas-state.svelte.ts";
  import { drawsComments, tableAccessibleLabel, type TableNode } from "../flow-elements.ts";
  import { cardColumnOf, cardTableOf } from "../table-card-values.ts";
  import { startTableResize } from "../table-resize.ts";

  let { data, selected, type, width, positionAbsoluteX }: NodeProps<TableNode> = $props();

  const canvas = useCanvasState();
  const layout = useLayoutState();
  const selection = useSelectionState();
  const areCommentsDrawn = $derived(drawsComments(type, layout.areCommentsShown));
  const table = $derived(data.table);
  // Selected, or touched by the lasso while it is drawn (SE-01.2).
  const isDrawnSelected = $derived(selected || canvas.isInLasso(table.id));
  const cardColumns = $derived(table.columns.map(cardColumnOf));
  /**
   * Connection dots only at the full level, where lines are drawn from them (RL-01). Svelte
   * Flow's Handle components, which start a line, are mounted only where a line can start: on
   * the table under the pointer and on a selected one. Every other full table draws the same
   * dots and header anchors as plain elements (`plainDot`), which Svelte Flow measures as
   * handles, so a pan that brings many full tables into view mounts each one faster (CV-25.4).
   * At the keys level there are no dots: lines take their ends from the handles the node is
   * given (Svelte Flow keeps them when it finds none in the page, patches/@xyflow%2Fsystem,
   * PF-01.4).
   */
  const hasDots = $derived(type === "table");
  let isPointerOver = $state(false);
  /** Set when the pointer leaves while a line is drawn, so the line's own handle stays. */
  let hasLeftWhileConnecting = false;
  // Nothing is drawn from a canvas that is only looked at, so its dots only anchor the lines.
  const hasHandleComponents = $derived(
    hasDots && !canvas.isViewOnly && (isPointerOver || isDrawnSelected),
  );

  function handlePointerLeave() {
    if (canvas.isConnecting) {
      hasLeftWhileConnecting = true;
      return;
    }
    isPointerOver = false;
  }

  $effect(() => {
    if (!canvas.isConnecting && hasLeftWhileConnecting) {
      hasLeftWhileConnecting = false;
      isPointerOver = false;
    }
  });
  const handlePositions = { left: Position.Left, right: Position.Right } as const;
  /**
   * Svelte Flow draws a handle as a "Handle" button with tabindex -1; inside the table's button
   * that is a control in a control and adds "Handle" to the table's name (TH-04.3, axe
   * nested-interactive). The dots are for the pointer only; the keyboard links a column with
   * its Edit link to (part 2 of TH-04), so they are hidden from assistive tech.
   */
  const handleOutOfAccessibilityTree = {
    role: undefined,
    "aria-label": undefined,
    tabindex: undefined,
    "aria-hidden": "true",
  } as const;

  function startResize(event: PointerEvent, edge: ResizeEdge) {
    startTableResize(event, edge, canvas, {
      tableId: table.id,
      box: { x: positionAbsoluteX, width: width ?? table.w },
      minimumWidth: tableMinimumWidthFor(table),
      snap: (value) => layout.snap(value),
    });
  }
</script>

{#snippet connectionDot(column: TableCardColumn, side: ResizeEdge)}
  <Handle
    type="source"
    position={handlePositions[side]}
    id="{column.id}-{side}"
    {...handleOutOfAccessibilityTree}
    class="column-dot {canvas.isConnecting || isDrawnSelected
      ? 'opacity-100'
      : 'opacity-0 group-hover/table:opacity-100'}"
  />
{/snippet}

<!-- A connection dot drawn as Svelte Flow's handle draws it, without the component: the same
     classes, so it looks the same (shown while a line is drawn, hidden at rest), and the same
     `source` class and handle data, so Svelte Flow measures it as a handle and the lines end
     where they end on the real handles and on the design preview (CV-19.4). -->
{#snippet plainDot(column: TableCardColumn, side: ResizeEdge)}
  <div
    aria-hidden="true"
    data-handleid="{column.id}-{side}"
    data-handlepos={side}
    class="svelte-flow__handle svelte-flow__handle-{side} source column-dot {canvas.isConnecting
      ? 'opacity-100'
      : canvas.isViewOnly
        ? 'opacity-0'
        : 'opacity-0 group-hover/table:opacity-100'}"
  ></div>
{/snippet}

<TableCard
  accessibleLabel={tableAccessibleLabel(table, canvas.changeOf("table", table.id))}
  table={cardTableOf(table, width ?? table.w, canvas.colorOf("table", table.id, table.color))}
  change={canvas.changeOf("table", table.id)}
  columnChanges={canvas.changeMarks?.column}
  columns={cardColumns}
  isSelected={isDrawnSelected}
  isDimmed={canvas.isDimmed(table.id)}
  showsComments={areCommentsDrawn}
  zoom={canvas.zoom}
  highlightedColumnIds={canvas.highlightedColumnIds}
  selectedColumnId={selection.selectedColumnId}
  issueCount={canvas.issueCountByTable[table.id] ?? 0}
  onIssueClick={() => canvas.callbacks.openIssues()}
  canResize={canvas.isEditable && type === "table"}
  class="table-node relative [.svelte-flow\_\_node:focus-visible_&]:ring-3 [.svelte-flow\_\_node:focus-visible_&]:ring-ring/50 {table.locked
    ? 'nopan'
    : ''}"
  connectionDot={hasHandleComponents ? connectionDot : hasDots ? plainDot : undefined}
  attributes={{
    ondblclick: () => canvas.callbacks.revealTableInList(table.id),
    onpointerenter: () => {
      isPointerOver = true;
    },
    onpointerleave: handlePointerLeave,
  }}
  onColumnDoubleClick={(columnId) => {
    canvas.callbacks.editColumn(table.id, columnId);
  }}
  onColumnClick={(columnId) => canvas.callbacks.selectColumn(table.id, columnId)}
  onResizeStart={startResize}
  onFitWidth={() => canvas.callbacks.fitTableWidth(table.id)}
  onToggleLocked={table.stub ? undefined : () => canvas.callbacks.toggleTableLocked(table.id)}
  onToggleCollapsed={table.stub || canvas.isViewOnly
    ? undefined
    : () => canvas.callbacks.toggleTableCollapsed(table.id)}
>
  {#if hasHandleComponents}
    {#each ["left", "right"] as const as side (side)}
      <Handle
        type="source"
        position={handlePositions[side]}
        id="table-{side}"
        {...handleOutOfAccessibilityTree}
        class="table-anchor"
        isConnectable={false}
        style="top: 17px;"
      />
    {/each}
  {:else if hasDots}
    {#each ["left", "right"] as const as side (side)}
      <div
        aria-hidden="true"
        data-handleid="table-{side}"
        data-handlepos={side}
        class="svelte-flow__handle svelte-flow__handle-{side} source table-anchor"
        style="top: 17px;"
      ></div>
    {/each}
  {/if}
</TableCard>
