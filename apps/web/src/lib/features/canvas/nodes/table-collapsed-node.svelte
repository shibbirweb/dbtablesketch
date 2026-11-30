<script lang="ts">
  // A collapsed table (`table-collapsed`, CV-12) at the full and keys levels: the header only,
  // with its column count. Every relationship end attaches to the two table handles (CV-12.2).
  import { Handle, Position, type NodeProps } from "@xyflow/svelte";

  import { tableHeaderHeight } from "../canvas-geometry.ts";
  import type { TableNode } from "../flow-elements.ts";
  import { tableColorStyle } from "../table-colors.ts";
  import TableHeader from "./table-header.svelte";

  let { data, selected, width }: NodeProps<TableNode> = $props();

  const table = $derived(data.table);
</script>

<div
  class="table-node relative rounded-lg border bg-card font-mono text-[12px] shadow-sm {selected
    ? 'border-blueprint ring-2 ring-blueprint/25'
    : ''}"
  style="width: {width ??
    table.w}px; height: {tableHeaderHeight}px; --table-color: {tableColorStyle(table.color)};"
  data-table-node={table.id}
  data-collapsed="true"
>
  <TableHeader {table} isRounded />
  <Handle type="source" position={Position.Left} id="table-left" class="table-handle" />
  <Handle type="source" position={Position.Right} id="table-right" class="table-handle" />
</div>
