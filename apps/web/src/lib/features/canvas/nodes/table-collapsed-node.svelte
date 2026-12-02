<script lang="ts">
  // A collapsed table (`table-collapsed`, CV-12) at the full and keys levels: the shared table
  // card's header only, rounded all round, with its column count, as the design preview draws it
  // (CV-19). Every relationship end attaches to the two table handles it is given (CV-12.2); it
  // has no handle components, like the compact node. Double-clicking the header renames it
  // (CV-13). Selected, it resizes its width like the full node (TB-11.3).
  import type { NodeProps } from "@xyflow/svelte";

  import TableCard from "#lib/features/canvas-ui/table-card/table-card.svelte";
  import { tableMinimumWidthFor } from "#lib/features/canvas-ui/table-card/table-width.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";

  import { useCanvasState } from "../canvas-state.svelte.ts";
  import type { TableNode } from "../flow-elements.ts";
  import { cardTableOf } from "../table-card-values.ts";
  import { startTableResize } from "../table-resize.ts";
  import TableNameEditor from "./table-name-editor.svelte";

  let { data, selected, width, positionAbsoluteX }: NodeProps<TableNode> = $props();

  const canvas = useCanvasState();
  const layout = useLayoutState();
  const table = $derived(data.table);
  const noColumnIds: ReadonlySet<string> = new Set();
</script>

{#snippet nameEditor()}
  <TableNameEditor tableId={table.id} tableName={table.name} />
{/snippet}

<TableCard
  table={{ ...cardTableOf(table, width ?? table.w), isCollapsed: true }}
  columns={[]}
  isSelected={selected}
  showsComments={false}
  zoom={canvas.zoom}
  highlightedColumnIds={noColumnIds}
  canResize={canvas.isEditable}
  class="table-node relative"
  attributes={{ "data-collapsed": "true" }}
  nameEditor={canvas.renamingTableId === table.id ? nameEditor : undefined}
  onResizeStart={(event, edge) =>
    startTableResize(event, edge, canvas, {
      tableId: table.id,
      box: { x: positionAbsoluteX, width: width ?? table.w },
      minimumWidth: tableMinimumWidthFor(table),
      snap: (value) => layout.snap(value),
    })}
  onFitWidth={() => canvas.callbacks.fitTableWidth(table.id)}
  onHeaderDoubleClick={() => {
    if (canvas.isEditable && !table.stub) {
      canvas.renamingTableId = table.id;
    }
  }}
/>
