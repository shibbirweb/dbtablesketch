<script lang="ts">
  // A collapsed table (`table-collapsed`, CV-12), every table under Table names only (CV-22) and
  // every table at the name-only level below 25% (PF-01.2, D3): the shared table card's header
  // only, rounded all round, with its column count, as the design preview draws it (CV-19). Every relationship end attaches to the two table handles it is given (CV-12.2); it
  // has no handle components, like the compact node. Double-clicking it opens it in the Tables
  // list (NV-02.3). Selected, it resizes its width like the full node (TB-11.3). Its node carries
  // its accessible name (`ariaLabel` in `flow-elements.ts`), so the card has no hidden label.
  import type { NodeProps } from "@xyflow/svelte";

  import TableCard from "#lib/features/canvas-ui/table-card/table-card.svelte";
  import { tableMinimumWidthFor } from "#lib/features/canvas-ui/table-card/table-width.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";

  import { useCanvasState } from "../canvas-state.svelte.ts";
  import type { TableNode } from "../flow-elements.ts";
  import { cardTableOf } from "../table-card-values.ts";
  import { startTableResize } from "../table-resize.ts";

  let { data, selected, width, positionAbsoluteX }: NodeProps<TableNode> = $props();

  const canvas = useCanvasState();
  const layout = useLayoutState();
  const table = $derived(data.table);
  // Selected, or touched by the lasso while it is drawn (SE-01.2).
  const isDrawnSelected = $derived(selected || canvas.isInLasso(table.id));
  const noColumnIds: ReadonlySet<string> = new Set();
</script>

<TableCard
  table={{
    ...cardTableOf(table, width ?? table.w, canvas.colorOf("table", table.id, table.color)),
    isCollapsed: true,
  }}
  change={canvas.changeOf("table", table.id)}
  columns={[]}
  isSelected={isDrawnSelected}
  isDimmed={canvas.isDimmed(table.id)}
  showsComments={false}
  zoom={canvas.zoom}
  highlightedColumnIds={noColumnIds}
  issueCount={canvas.issueCountByTable[table.id] ?? 0}
  onIssueClick={() => canvas.callbacks.openIssues()}
  canResize={canvas.isEditable}
  class="table-node relative [.svelte-flow\_\_node:focus-visible_&]:ring-3 [.svelte-flow\_\_node:focus-visible_&]:ring-ring/50 {table.locked
    ? 'nopan'
    : ''}"
  attributes={{
    "data-collapsed": "true",
    ondblclick: () => canvas.callbacks.revealTableInList(table.id),
  }}
  onResizeStart={(event, edge) =>
    startTableResize(event, edge, canvas, {
      tableId: table.id,
      box: { x: positionAbsoluteX, width: width ?? table.w },
      minimumWidth: tableMinimumWidthFor(table),
      snap: (value) => layout.snap(value),
    })}
  onFitWidth={() => canvas.callbacks.fitTableWidth(table.id)}
  onToggleLocked={table.stub ? undefined : () => canvas.callbacks.toggleTableLocked(table.id)}
  onToggleCollapsed={table.stub || canvas.isViewOnly
    ? undefined
    : () => canvas.callbacks.toggleTableCollapsed(table.id)}
/>
