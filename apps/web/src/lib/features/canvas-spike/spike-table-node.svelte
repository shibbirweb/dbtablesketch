<script lang="ts">
  // SPIKE-01 (#305): a table node at the full (`table`) and keys (`table-keys`) levels of detail,
  // styled like the design preview's table (features/canvas/table-node.svelte): colored header,
  // one row per drawn column with key icon, name, type and `?` for nullable. Table handles at the
  // header and one handle per drawn column on each side (11-ui-architecture.md, Anchors).
  import FingerprintIcon from "@lucide/svelte/icons/fingerprint";
  import KeyRoundIcon from "@lucide/svelte/icons/key-round";
  import LinkIcon from "@lucide/svelte/icons/link";
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";
  import { Handle, Position, type NodeProps } from "@xyflow/svelte";
  import { getContext } from "svelte";
  import type { SvelteSet } from "svelte/reactivity";

  import { canvasHeaderHeight, canvasRowHeight, type TableNodeData } from "./spike-flow-elements.ts";
  import { tableColorToken } from "./table-color.ts";

  let { data, selected, type }: NodeProps & { data: TableNodeData } = $props();
  const lassoHighlightedIds = getContext<SvelteSet<string> | undefined>("lasso-highlighted-ids");
  const table = $derived(data.table);
  const isHighlighted = $derived(lassoHighlightedIds?.has(table.id) ?? false);
  const hiddenColumnCount = $derived(table.column_count - table.columns.length);
</script>

<div
  class="group/table rounded-lg border bg-card text-left font-mono text-[12px] shadow-sm {selected || isHighlighted
    ? 'border-blueprint ring-2 ring-blueprint/25'
    : ''}"
  style="width: {table.w}px; height: {canvasHeaderHeight + table.column_count * canvasRowHeight}px; --table-color: {tableColorToken(table.color)};"
>
  <div
    class="spike-table-header relative flex items-center gap-2 rounded-t-lg border-b border-t-[3px] border-t-(--table-color) bg-[color-mix(in_oklab,var(--table-color)_12%,var(--card))] px-3"
    style="height: {canvasHeaderHeight}px;"
  >
    <span class="truncate font-semibold text-foreground">{table.name}</span>
    {#if table.has_comment}
      <span class="ml-auto flex shrink-0"><MessageSquareIcon class="size-3 text-muted-foreground" /></span>
    {/if}
    <Handle type="source" position={Position.Left} id="table-left" class="spike-handle" />
    <Handle type="source" position={Position.Right} id="table-right" class="spike-handle" />
  </div>
  {#each table.columns as column, index (column.id)}
    <div
      class="relative flex items-center gap-2 px-3 {index % 2 === 1 ? 'bg-row-alternate' : ''}"
      style="height: {canvasRowHeight}px;"
    >
      <span class="flex w-3.5 shrink-0 justify-center">
        {#if column.primary_key}
          <KeyRoundIcon class="size-3 text-key" />
        {:else if column.foreign_key}
          <LinkIcon class="size-3 text-blueprint" />
        {:else if column.unique}
          <FingerprintIcon class="size-3 text-muted-foreground" />
        {/if}
      </span>
      <span class="truncate text-foreground {column.primary_key ? 'font-semibold' : ''}">{column.name}</span>
      <span class="ml-auto shrink-0 text-muted-foreground">
        {column.type}{#if column.nullable}<span class="text-warning">?</span>{/if}
      </span>
      <Handle type="source" position={Position.Left} id="{column.id}-left" class="spike-handle" />
      <Handle type="source" position={Position.Right} id="{column.id}-right" class="spike-handle" />
    </div>
  {/each}
  {#if type === "table-keys" && hiddenColumnCount > 0}
    <div class="px-3 font-sans text-[11px] text-muted-foreground italic" style="line-height: {canvasRowHeight}px;">
      {hiddenColumnCount} more columns
    </div>
  {/if}
</div>
