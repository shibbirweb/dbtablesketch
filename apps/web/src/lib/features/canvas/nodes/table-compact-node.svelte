<script lang="ts">
  // A table at the lowest level of detail (`table-compact`, below 25% zoom): its name and color
  // only, at its full size so it keeps its place (11-ui-architecture.md, What is rendered). Also
  // the far end of a line to a table outside the view (a stub). Only the two table handles.
  import { Handle, Position, type NodeProps } from "@xyflow/svelte";

  import { tableHeaderHeight, tableHeight } from "../canvas-geometry.ts";
  import type { TableNode } from "../flow-elements.ts";
  import { tableColorStyle } from "../table-colors.ts";

  let { data, selected, width }: NodeProps<TableNode> = $props();

  const table = $derived(data.table);
</script>

<div
  class="table-node relative rounded-lg border border-t-[6px] border-t-(--table-color) bg-[color-mix(in_oklab,var(--table-color)_12%,var(--card))] {selected
    ? 'border-blueprint ring-4 ring-blueprint/40'
    : ''} {table.stub ? 'opacity-70' : ''}"
  style="width: {width ?? table.w}px; height: {tableHeight(
    table,
  )}px; --table-color: {tableColorStyle(table.color)};"
  data-table-node={table.id}
>
  <div class="truncate px-3 pt-2 font-mono text-[28px] font-semibold text-foreground">
    {table.name}
  </div>
  <Handle
    type="source"
    position={Position.Left}
    id="table-left"
    class="table-anchor"
    style="top: {tableHeaderHeight / 2}px;"
  />
  <Handle
    type="source"
    position={Position.Right}
    id="table-right"
    class="table-anchor"
    style="top: {tableHeaderHeight / 2}px;"
  />
</div>
