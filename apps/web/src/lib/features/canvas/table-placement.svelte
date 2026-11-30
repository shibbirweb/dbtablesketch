<script lang="ts">
  // Placing a new table (CV-11, TB-01.1): after Add table or `T`, an outline of the new table
  // follows the pointer; a click creates the table there (snapped to the grid when snapping is
  // on), and Escape cancels without creating anything (CV-11.2).
  import { useSvelteFlow } from "@xyflow/svelte";

  import { useTableActions } from "#lib/commands/table-actions.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useViewportState } from "#lib/state/viewport-state.svelte.ts";

  import { columnRowHeight, snapToStep, tableHeaderHeight } from "./canvas-geometry.ts";
  import { useCanvasState } from "./canvas-state.svelte.ts";

  let { container }: { container: HTMLDivElement | null } = $props();

  const flow = useSvelteFlow();
  const canvas = useCanvasState();
  const layout = useLayoutState();
  const viewport = useViewportState();
  const actions = useTableActions();
  const newTableWidth = 240;
  const newTableHeight = tableHeaderHeight + columnRowHeight;

  let pointer = $state<{ x: number; y: number } | null>(null);

  /** The diagram point under the pointer, snapped when snapping is on. */
  function diagramPoint(clientX: number, clientY: number) {
    const point = flow.screenToFlowPosition({ x: clientX, y: clientY }, { snapToGrid: false });
    return layout.isSnapToGridOn ? { x: snapToStep(point.x), y: snapToStep(point.y) } : point;
  }

  const outline = $derived.by(() => {
    if (!pointer || !container) {
      return null;
    }
    const bounds = container.getBoundingClientRect();
    const point = diagramPoint(pointer.x, pointer.y);
    return {
      left: point.x * viewport.zoom + viewport.x,
      top: point.y * viewport.zoom + viewport.y,
      width: newTableWidth * viewport.zoom,
      height: newTableHeight * viewport.zoom,
      isInside:
        pointer.x >= bounds.left &&
        pointer.x <= bounds.right &&
        pointer.y >= bounds.top &&
        pointer.y <= bounds.bottom,
    };
  });

  function place(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    canvas.isPlacingTable = false;
    void actions.addTableAt(diagramPoint(event.clientX, event.clientY));
  }

  /** Escape cancels (CV-11.2); Enter places the table in the middle of the view (keyboard). */
  function handlePlacementKeys(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      canvas.isPlacingTable = false;
    } else if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      canvas.isPlacingTable = false;
      const center = viewport.viewCenter();
      const point = { x: center.x - newTableWidth / 2, y: center.y - newTableHeight / 2 };
      void actions.addTableAt(
        layout.isSnapToGridOn ? { x: snapToStep(point.x), y: snapToStep(point.y) } : point,
      );
    }
  }
</script>

<svelte:window onkeydowncapture={handlePlacementKeys} />

<!-- The pointer way to place a table; with the keyboard, Enter places it in the middle of the
     view. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
  class="absolute inset-0 z-10 cursor-crosshair"
  data-testid="table-placement"
  onpointermove={(event) => (pointer = { x: event.clientX, y: event.clientY })}
  onpointerleave={() => (pointer = null)}
  onclick={place}
>
  {#if outline?.isInside}
    <div
      aria-hidden="true"
      class="pointer-events-none absolute rounded-lg border-2 border-dashed border-blueprint bg-blueprint-soft/60"
      style="left: {outline.left}px; top: {outline.top}px; width: {outline.width}px; height: {outline.height}px;"
    ></div>
  {/if}
  <p
    role="status"
    class="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-md border bg-card/95 px-2.5 py-1 text-xs text-muted-foreground shadow"
  >
    {messages.canvas.placeTableHint}
  </p>
</div>
