<script lang="ts">
  // A collapsed table (`table-collapsed`, CV-12) at the full and keys levels: the header only,
  // rounded all round, with its column count, as the design preview draws it (CV-19). Every
  // relationship end attaches to the two table handles (CV-12.2), which are never shown.
  import { Handle, Position, type NodeProps } from "@xyflow/svelte";

  import type { TableNode } from "../flow-elements.ts";
  import { tableColorStyle } from "../table-colors.ts";
  import TableCornerMarks from "./table-corner-marks.svelte";
  import TableHeader from "./table-header.svelte";

  let { data, selected, width }: NodeProps<TableNode> = $props();

  const table = $derived(data.table);
</script>

<div
  class="table-node group/table relative rounded-lg border bg-card text-left font-mono text-[12px] shadow-sm transition-[box-shadow,opacity] select-none hover:shadow-md {selected
    ? 'border-blueprint ring-2 ring-blueprint/25'
    : ''}"
  style="width: {width ?? table.w}px; --table-color: {tableColorStyle(table.color)};"
  data-table-node={table.id}
  data-collapsed="true"
>
  <TableHeader {table} isCollapsed />
  <Handle type="source" position={Position.Left} id="table-left" class="table-anchor" />
  <Handle type="source" position={Position.Right} id="table-right" class="table-anchor" />
  {#if selected}
    <TableCornerMarks />
  {/if}
</div>
