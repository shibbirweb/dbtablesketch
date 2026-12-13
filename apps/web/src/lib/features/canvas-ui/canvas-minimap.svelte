<script lang="ts">
  // The minimap (CV-04), shared by both canvases: every group, table and note in small, and a
  // frame for what the view shows. Clicking or dragging on it moves the view there. Pointer only;
  // the keyboard pans with the canvas shortcuts and locates tables from the Tables panel. Each
  // canvas passes its shapes with their colors as CSS (theme tokens, so it follows the theme)
  // and the bounds and view frame from `minimap-geometry.ts`.
  import { messages } from "#lib/i18n/en.ts";

  import type { MinimapRectangle, MinimapShape } from "./minimap-geometry.ts";

  type Props = {
    bounds: MinimapRectangle;
    groupRegions: readonly MinimapShape[];
    tables: readonly MinimapShape[];
    notes: readonly MinimapShape[];
    viewRectangle: MinimapRectangle;
    onNavigate?: (diagramX: number, diagramY: number) => void;
  };

  let { bounds, groupRegions, tables, notes, viewRectangle, onNavigate }: Props = $props();

  const minimapWidth = 200;
  const minimapHeight = $derived(
    Math.max(80, Math.min(160, (bounds.height / bounds.width) * minimapWidth)),
  );
  let isDragging = false;

  function navigateTo(event: PointerEvent) {
    if (!onNavigate) {
      return;
    }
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
  data-minimap
  role="img"
  aria-label={messages.minimap}
  class="relative overflow-hidden rounded-lg border bg-card/95 shadow-sm backdrop-blur"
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
        data-minimap-group={groupRegion.id}
        x={groupRegion.x}
        y={groupRegion.y}
        width={groupRegion.width}
        height={groupRegion.height}
        rx="12"
        style="fill: color-mix(in oklab, {groupRegion.color} 12%, transparent);"
      />
    {/each}
    {#each tables as table (table.id)}
      <rect
        data-minimap-table={table.id}
        x={table.x}
        y={table.y}
        width={table.width}
        height={table.height}
        rx="6"
        style="fill: color-mix(in oklab, {table.color} 55%, var(--card));"
      />
    {/each}
    {#each notes as note (note.id)}
      <rect
        data-minimap-note={note.id}
        x={note.x}
        y={note.y}
        width={note.width}
        height={note.height}
        rx="4"
        style="fill: {note.color};"
      />
    {/each}
  </svg>
  <!-- The view frame on a picture of its own over the shapes, at the same size and scale, so a
       pan that moves the frame does not paint every shape again (PF-01.5, #694). -->
  <svg
    aria-hidden="true"
    width={minimapWidth}
    height={minimapHeight}
    viewBox="{bounds.x} {bounds.y} {bounds.width} {bounds.height}"
    class="pointer-events-none absolute top-0 left-0 block"
  >
    <rect
      data-minimap-view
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
