<script lang="ts">
  // SPIKE-01 (#305): a collapsed table (`table-collapsed`, CV-12) at the full and keys levels:
  // the header only, every relationship end on the two table handles.
  import { Handle, Position, type NodeProps } from "@xyflow/svelte";

  import { canvasHeaderHeight, type TableNodeData } from "./spike-flow-elements.ts";
  import { tableColorToken } from "./table-color.ts";

  let { data, selected }: NodeProps & { data: TableNodeData } = $props();
  const table = $derived(data.table);
</script>

<div
  class="relative flex items-center gap-2 rounded-lg border border-t-[3px] border-t-(--table-color) bg-[color-mix(in_oklab,var(--table-color)_12%,var(--card))] px-3 font-mono text-[12px] shadow-sm {selected
    ? 'border-blueprint ring-2 ring-blueprint/25'
    : ''}"
  style="width: {table.w}px; height: {canvasHeaderHeight}px; --table-color: {tableColorToken(table.color)};"
>
  <span class="truncate font-semibold text-foreground">{table.name}</span>
  <span class="ml-auto text-muted-foreground">{table.column_count}</span>
  <Handle type="source" position={Position.Left} id="table-left" class="spike-handle" />
  <Handle type="source" position={Position.Right} id="table-right" class="spike-handle" />
</div>
