<script lang="ts">
  // The far end of a line to a table outside the view (a stub, `table-compact`): its name and
  // color only, at its full size so it keeps its place (11-ui-architecture.md, What is rendered).
  // The name-only level below 25% draws the header card instead (PF-01.2, D3). Focus mode dims it as it dims
  // the full card (CV-21). It has no handle components: lines take their ends from the handles
  // the node is given (flow-elements.ts; Svelte Flow keeps them when it finds none in the page,
  // patches/@xyflow%2Fsystem), so it mounts fast (PF-01.4).
  import type { NodeProps } from "@xyflow/svelte";

  import { tableHeight } from "../canvas-geometry.ts";
  import { useCanvasState } from "../canvas-state.svelte.ts";
  import { tableAccessibleLabel, type TableNode } from "../flow-elements.ts";

  let { data, selected, width }: NodeProps<TableNode> = $props();

  const canvas = useCanvasState();
  const table = $derived(data.table);
  const change = $derived(canvas.changeOf("table", table.id));
  // Selected, or touched by the lasso while it is drawn (SE-01.2).
  const isDrawnSelected = $derived(selected || canvas.isInLasso(table.id));
</script>

<div
  class="table-node relative rounded-lg border border-t-[6px] border-t-(--table-color) bg-[color-mix(in_oklab,var(--table-color)_12%,var(--card))] {isDrawnSelected
    ? 'border-blueprint ring-4 ring-blueprint/40'
    : ''} {canvas.isDimmed(table.id) ? 'opacity-25' : table.stub ? 'opacity-70' : ''}"
  style="width: {width ?? table.w}px; height: {tableHeight(
    table,
  )}px; --table-color: {canvas.colorOf('table', table.id, table.color)};"
  data-table-node={table.id}
  data-change={change}
>
  <span class="sr-only">{tableAccessibleLabel(table, change)}</span>
  <div
    aria-hidden="true"
    class="truncate px-3 pt-2 font-mono text-[28px] font-semibold text-foreground {change ===
    'removed'
      ? 'line-through'
      : ''}"
  >
    {#if table.schema_name}<span class="font-normal text-muted-foreground"
        >{table.schema_name}.</span
      >{/if}{table.name}
  </div>
</div>
