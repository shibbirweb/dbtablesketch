<script lang="ts">
  // The minimap (CV-04): every group, table and note in small, and a frame for what the view
  // shows. Clicking or dragging on it moves the view there. Pointer only; the keyboard pans with
  // the canvas shortcuts and locates tables from the Tables panel.
  import type { SampleNote, SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { type Rectangle, tableHeight } from "./table-geometry.ts";

  type Props = {
    bounds: Rectangle;
    tables: SampleTable[];
    showsComments: boolean;
    groupRegions: { id: string; color: string; region: Rectangle }[];
    notes: SampleNote[];
    viewRectangle: Rectangle;
    onNavigate: (diagramX: number, diagramY: number) => void;
  };

  let { bounds, tables, showsComments, groupRegions, notes, viewRectangle, onNavigate }: Props =
    $props();

  const minimapWidth = 200;
  const minimapHeight = $derived(
    Math.max(80, Math.min(160, (bounds.height / bounds.width) * minimapWidth)),
  );
  let isDragging = false;

  function navigateTo(event: PointerEvent) {
    const svgRect = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    const scale = Math.max(bounds.width / svgRect.width, bounds.height / svgRect.height);
    const offsetX = (svgRect.width * scale - bounds.width) / 2;
    const offsetY = (svgRect.height * scale - bounds.height) / 2;
    onNavigate(
      bounds.x - offsetX + (event.clientX - svgRect.left) * scale,
      bounds.y - offsetY + (event.clientY - svgRect.top) * scale,
    );
  }
</script>

<div
  data-canvas-control
  class="overflow-hidden rounded-lg border bg-card/95 shadow-sm backdrop-blur"
  title={messages.minimap}
>
  <svg
    aria-hidden="true"
    width={minimapWidth}
    height={minimapHeight}
    viewBox="{bounds.x} {bounds.y} {bounds.width} {bounds.height}"
    class="block cursor-pointer"
    onpointerdown={(event) => {
      isDragging = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      navigateTo(event);
    }}
    onpointermove={(event) => {
      if (isDragging) {
        navigateTo(event);
      }
    }}
    onpointerup={() => (isDragging = false)}
  >
    {#each groupRegions as groupRegion (groupRegion.id)}
      <rect
        x={groupRegion.region.x}
        y={groupRegion.region.y}
        width={groupRegion.region.width}
        height={groupRegion.region.height}
        rx="12"
        style="fill: color-mix(in oklab, var(--table-{groupRegion.color}) 12%, transparent);"
      />
    {/each}
    {#each tables as table (table.id)}
      <rect
        x={table.x}
        y={table.y}
        width={table.width}
        height={tableHeight(table, showsComments)}
        rx="6"
        style="fill: color-mix(in oklab, var(--table-{table.color}) 55%, var(--card));"
      />
    {/each}
    {#each notes as note (note.id)}
      <rect
        x={note.x}
        y={note.y}
        width={note.width}
        height={note.height}
        rx="4"
        style="fill: var(--note-{note.color});"
      />
    {/each}
    <rect
      x={viewRectangle.x}
      y={viewRectangle.y}
      width={viewRectangle.width}
      height={viewRectangle.height}
      rx="4"
      class="fill-blueprint/10 stroke-blueprint"
      stroke-width={bounds.width / 100}
    />
  </svg>
</div>
