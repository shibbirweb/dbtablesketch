<script lang="ts">
  // A table at the full (`table`) and keys (`table-keys`) levels of detail (11-ui-architecture.md,
  // Nodes and edges), with the design preview's markup and classes (CV-19, Design preview
  // parity): the colored header, then one row per drawn column with its key icon, name, a comment
  // icon whose text shows on hover (CO-12.1), the type and `?` when nullable (CO-02.2; an enum's
  // type cut at half the row, its values in the tooltip). At the
  // keys level only key columns are drawn, like the preview's Keys only display (owner,
  // 2026-12-02). With Show comments, the full level draws the table comment under the header and
  // each column comment under its row, one line each, cut with an ellipsis (CO-12.3).
  // At the full level every row has a connection dot on each side (Svelte Flow handles restyled
  // as the preview's round dots, 10px on screen at any zoom, CV-19.1), shown on hover, on the
  // selected table and while a relationship is drawn; dragging from one draws a relationship
  // (RL-01). The table handles at the header only anchor lines and are never shown. The key icon follows the key
  // type: primary, a foreign key's link, unique or index (IX-01). The rows a selected line joins
  // are highlighted (RL-04). A selected table gets the blue border, the soft ring and a square
  // mark at each corner (CV-19.2); at the full level its left and right edges change its width
  // (TB-11).
  import FingerprintIcon from "@lucide/svelte/icons/fingerprint";
  import KeyRoundIcon from "@lucide/svelte/icons/key-round";
  import LinkIcon from "@lucide/svelte/icons/link";
  import ListTreeIcon from "@lucide/svelte/icons/list-tree";
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";
  import {
    Handle,
    NodeResizeControl,
    Position,
    ResizeControlVariant,
    type NodeProps,
  } from "@xyflow/svelte";

  import { messages } from "#lib/i18n/en.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";

  import { columnRowHeight, commentLineHeight, minimumTableWidth } from "../canvas-geometry.ts";
  import { useCanvasState } from "../canvas-state.svelte.ts";
  import { drawsComments, type TableNode } from "../flow-elements.ts";
  import { tableColorStyle } from "../table-colors.ts";
  import TableCornerMarks from "./table-corner-marks.svelte";
  import TableHeader from "./table-header.svelte";

  let { data, selected, type, width }: NodeProps<TableNode> = $props();

  const canvas = useCanvasState();
  const layout = useLayoutState();
  const selection = useSelectionState();
  const areCommentsDrawn = $derived(drawsComments(type, layout.areCommentsShown));
  const table = $derived(data.table);
  const canResize = $derived(selected && type === "table" && canvas.isEditable);
  /**
   * Handle components only at the full level, where lines are drawn from them (RL-01). At the
   * keys level lines take their ends from the handles the node is given (Svelte Flow keeps them
   * when it finds none in the page, patches/@xyflow%2Fsystem), so a node mounts faster
   * while a pan brings many into view (PF-01.4).
   */
  const hasHandleComponents = $derived(type === "table");
  const minimumWidth = $derived(minimumTableWidth(table));
  const handleSides = [
    { side: "left", position: Position.Left },
    { side: "right", position: Position.Right },
  ] as const;

  function finishResize(_event: unknown, params: { x: number; width: number }) {
    void canvas.callbacks.resizeTable(table.id, params.x, params.width);
  }
</script>

<div
  class="table-node group/table relative rounded-lg border bg-card text-left font-mono text-[12px] shadow-sm transition-[box-shadow,opacity] select-none hover:shadow-md {selected
    ? 'border-blueprint ring-2 ring-blueprint/25'
    : ''}"
  style="width: {width ?? table.w}px; --table-color: {tableColorStyle(table.color)};"
  data-table-node={table.id}
>
  <TableHeader {table} isCommentShownBelow={areCommentsDrawn && table.comment !== ""} />
  {#if areCommentsDrawn && table.comment}
    <div
      aria-hidden="true"
      title={table.comment}
      class="truncate border-b px-3 font-sans text-[11px] leading-[18px] text-muted-foreground italic"
      style="height: {commentLineHeight}px;"
      data-table-comment
    >
      {table.comment}
    </div>
  {/if}
  {#if hasHandleComponents}
    {#each handleSides as handleSide (handleSide.side)}
      <Handle
        type="source"
        position={handleSide.position}
        id="table-{handleSide.side}"
        class="table-anchor"
        isConnectable={false}
        style="top: 17px;"
      />
    {/each}
  {/if}
  {#each table.columns as column, rowPosition (column.id)}
    {@const isLastRow = rowPosition === table.columns.length - 1}
    {@const hasCommentLine = areCommentsDrawn && column.comment !== ""}
    <!-- Rows are hidden from assistive tech: the node's label names the table, and the Tables
         list is the accessible way to read and edit columns. -->
    <div
      aria-hidden="true"
      data-column-row={column.id}
      class="relative flex items-center gap-2 px-3 {rowPosition % 2 === 1
        ? 'bg-row-alternate'
        : ''} {isLastRow && !hasCommentLine ? 'rounded-b-lg' : ''} {canvas.highlightedColumnIds.has(
        column.id,
      )
        ? 'is-relationship-end bg-blueprint-soft/70'
        : ''} {selection.selectedColumnId === column.id
        ? 'bg-blueprint-soft outline-1 -outline-offset-1 outline-blueprint/60'
        : ''}"
      style="height: {columnRowHeight}px;"
      onclick={() => canvas.callbacks.selectColumn(table.id, column.id)}
    >
      <span class="flex w-3.5 shrink-0 justify-center">
        {#if column.primary_key}
          <KeyRoundIcon class="size-3 text-key" data-key-icon="primary" />
        {:else if column.foreign_key}
          <LinkIcon class="size-3 text-blueprint" data-key-icon="foreign" />
        {:else if column.unique}
          <FingerprintIcon class="size-3 text-muted-foreground" data-key-icon="unique" />
        {:else if column.indexed}
          <ListTreeIcon class="size-3 text-muted-foreground" data-key-icon="index" />
        {/if}
      </span>
      <span class="truncate text-foreground {column.primary_key ? 'font-semibold' : ''}">
        {column.name}
      </span>
      {#if column.has_comment && !areCommentsDrawn}
        <span class="flex shrink-0" title={column.comment} data-column-comment-icon>
          <MessageSquareIcon class="size-3 text-muted-foreground" />
        </span>
      {/if}
      {#if column.enum_values}
        <!-- An enum's type can be long: it is cut short, with every value in the tooltip. -->
        <span
          class="ml-auto flex max-w-1/2 min-w-0 shrink-0 text-muted-foreground"
          title={messages.enumValuesTooltip(column.type.replace(/\(.*\)$/, ""), column.enum_values)}
          data-testid="column-type"
        >
          <span class="truncate">{column.type}</span>{#if column.nullable}<span class="text-warning"
              >?</span
            >{/if}
        </span>
      {:else}
        <span class="ml-auto shrink-0 text-muted-foreground" data-testid="column-type">
          {column.type}{#if column.nullable}<span class="text-warning">?</span>{/if}
        </span>
      {/if}
      {#each hasHandleComponents ? handleSides : [] as handleSide (handleSide.side)}
        <Handle
          type="source"
          position={handleSide.position}
          id="{column.id}-{handleSide.side}"
          class="column-dot {canvas.isConnecting || selected
            ? 'opacity-100'
            : 'opacity-0 group-hover/table:opacity-100'}"
        />
      {/each}
    </div>
    {#if hasCommentLine}
      <div
        aria-hidden="true"
        title={column.comment}
        class="truncate pr-3 pl-[2.375rem] font-sans text-[11px] leading-[16px] text-muted-foreground italic {rowPosition %
          2 ===
        1
          ? 'bg-row-alternate'
          : ''} {isLastRow ? 'rounded-b-lg' : ''}"
        style="height: {commentLineHeight}px;"
        data-column-comment-line
      >
        {column.comment}
      </div>
    {/if}
  {/each}
  {#if selected}
    <TableCornerMarks />
  {/if}
  {#if canResize}
    {#each ["left", "right"] as const as side (side)}
      <NodeResizeControl
        position={side}
        variant={ResizeControlVariant.Line}
        resizeDirection="horizontal"
        minWidth={minimumWidth}
        class="table-resize-edge"
        aria-label={messages.canvas.resizeTable(table.name)}
        onResizeEnd={finishResize}
      />
    {/each}
  {/if}
</div>
