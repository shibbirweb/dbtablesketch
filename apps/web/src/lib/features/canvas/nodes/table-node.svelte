<script lang="ts">
  // A table at the full (`table`) and keys (`table-keys`) levels of detail (11-ui-architecture.md,
  // Nodes and edges): the colored header, then one row per drawn column with its key icon, name,
  // a comment icon whose text shows on hover (CO-12.1), the type and `?` when nullable
  // (CO-02.2). At the keys level only key columns are drawn and the rest is counted. With Show
  // comments, the full level draws the table comment under the header and each column comment
  // under its row, one line each, cut with an ellipsis (CO-12.3). Table handles sit at the
  // header, one handle per row on each side (Anchors); dragging from a row's handle draws a
  // relationship (RL-01), the header's do not start one. The key icon follows the key type:
  // primary, a foreign key's link, unique or index (IX-01). The rows a selected line joins are
  // highlighted (RL-04). A selected table at the full level gets left and right edges that change
  // its width (TB-11).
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

  import {
    columnRowHeight,
    commentLineHeight,
    minimumTableWidth,
    tableHeight,
  } from "../canvas-geometry.ts";
  import { useCanvasState } from "../canvas-state.svelte.ts";
  import { drawsComments, type TableNode } from "../flow-elements.ts";
  import { tableColorStyle } from "../table-colors.ts";
  import TableHeader from "./table-header.svelte";

  let { data, selected, type, width }: NodeProps<TableNode> = $props();

  const canvas = useCanvasState();
  const layout = useLayoutState();
  const selection = useSelectionState();
  const areCommentsDrawn = $derived(drawsComments(type, layout.areCommentsShown));
  const table = $derived(data.table);
  const hiddenColumnCount = $derived(table.column_count - table.columns.length);
  const canResize = $derived(selected && type === "table" && canvas.isEditable);
  const minimumWidth = $derived(minimumTableWidth(table));

  function finishResize(_event: unknown, params: { x: number; width: number }) {
    void canvas.callbacks.resizeTable(table.id, params.x, params.width);
  }
</script>

<div
  class="table-node group/table rounded-lg border bg-card text-left font-mono text-[12px] shadow-sm {selected
    ? 'border-blueprint ring-2 ring-blueprint/25'
    : ''}"
  style="width: {width ?? table.w}px; height: {tableHeight(
    table,
  )}px; --table-color: {tableColorStyle(table.color)};"
  data-table-node={table.id}
>
  <TableHeader {table} />
  {#if areCommentsDrawn && table.comment}
    <div
      aria-hidden="true"
      class="truncate border-b px-3 font-sans text-[11px] text-muted-foreground italic"
      style="height: {commentLineHeight}px; line-height: {commentLineHeight}px;"
      data-table-comment
    >
      {table.comment}
    </div>
  {/if}
  <Handle
    type="source"
    position={Position.Left}
    id="table-left"
    class="table-handle"
    isConnectable={false}
    style="top: 17px;"
  />
  <Handle
    type="source"
    position={Position.Right}
    id="table-right"
    class="table-handle"
    isConnectable={false}
    style="top: 17px;"
  />
  {#each table.columns as column, rowPosition (column.id)}
    {@const isLastRow = rowPosition === table.columns.length - 1 && hiddenColumnCount === 0}
    {@const hasCommentLine = areCommentsDrawn && column.comment !== ""}
    <!-- Rows are hidden from assistive tech: the node's label names the table, and the Tables
         list is the accessible way to read and edit columns. -->
    <div
      aria-hidden="true"
      data-column-row={column.id}
      class="relative {rowPosition % 2 === 1 ? 'bg-row-alternate' : ''} {isLastRow
        ? 'rounded-b-lg'
        : ''} {selection.selectedColumnId === column.id
        ? 'bg-blueprint-soft outline-1 -outline-offset-1 outline-blueprint/60'
        : ''} {canvas.highlightedColumnIds.has(column.id) ? 'is-relationship-end' : ''}"
      onclick={() => canvas.callbacks.selectColumn(table.id, column.id)}
    >
      <div class="relative flex items-center gap-2 px-3" style="height: {columnRowHeight}px;">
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
        {#if column.has_comment}
          <span class="flex shrink-0" title={column.comment} data-column-comment-icon>
            <MessageSquareIcon class="size-3 text-muted-foreground" />
          </span>
        {/if}
        <span class="ml-auto shrink-0 text-muted-foreground" data-testid="column-type">
          {column.type}{#if column.nullable}<span class="text-warning">?</span>{/if}
        </span>
        <Handle type="source" position={Position.Left} id="{column.id}-left" class="table-handle" />
        <Handle
          type="source"
          position={Position.Right}
          id="{column.id}-right"
          class="table-handle"
        />
      </div>
      {#if hasCommentLine}
        <div
          class="truncate pr-3 pl-8.5 font-sans text-[11px] text-muted-foreground italic"
          style="height: {commentLineHeight}px; line-height: {commentLineHeight - 4}px;"
          data-column-comment-line
        >
          {column.comment}
        </div>
      {/if}
    </div>
  {/each}
  {#if table.column_count === 0}
    <div
      class="px-3 font-sans text-[11px] text-muted-foreground italic"
      style="line-height: {columnRowHeight}px;"
    >
      {messages.canvas.noColumns}
    </div>
  {:else if hiddenColumnCount > 0}
    <div
      class="px-3 font-sans text-[11px] text-muted-foreground italic"
      style="line-height: {columnRowHeight}px;"
    >
      {messages.canvas.moreColumns(hiddenColumnCount)}
    </div>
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
