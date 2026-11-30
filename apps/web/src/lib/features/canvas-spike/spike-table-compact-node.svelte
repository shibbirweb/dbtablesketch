<script lang="ts">
  // SPIKE-01 (#305): the lowest level of detail (`table-compact`), also used for stubs (the far
  // end of a line to a table outside the view rectangle): name and color only, at the table's
  // full size so it keeps its place. Only the two table handles.
  import { Handle, Position, type NodeProps } from "@xyflow/svelte";
  import { getContext } from "svelte";
  import type { SvelteSet } from "svelte/reactivity";

  import { canvasHeaderHeight, canvasRowHeight, type TableNodeData } from "./spike-flow-elements.ts";
  import { tableColorToken } from "./table-color.ts";

  let { data, selected }: NodeProps & { data: TableNodeData } = $props();
  const lassoHighlightedIds = getContext<SvelteSet<string> | undefined>("lasso-highlighted-ids");
  const table = $derived(data.table);
  const isHighlighted = $derived(lassoHighlightedIds?.has(table.id) ?? false);
</script>

<div
  class="relative rounded-lg border border-t-[6px] border-t-(--table-color) bg-[color-mix(in_oklab,var(--table-color)_12%,var(--card))] {selected ||
  isHighlighted
    ? 'border-blueprint ring-4 ring-blueprint/40'
    : ''} {table.stub ? 'opacity-70' : ''}"
  style="width: {table.w}px; height: {table.collapsed ? canvasHeaderHeight : canvasHeaderHeight + table.column_count * canvasRowHeight}px; --table-color: {tableColorToken(table.color)};"
>
  <div class="truncate px-3 pt-2 font-mono text-[28px] font-semibold text-foreground">{table.name}</div>
  <Handle type="source" position={Position.Left} id="table-left" class="spike-handle" style="top: {canvasHeaderHeight / 2}px;" />
  <Handle type="source" position={Position.Right} id="table-right" class="spike-handle" style="top: {canvasHeaderHeight / 2}px;" />
</div>
