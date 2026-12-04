<script lang="ts">
  // The handles of a selected relationship line (RL-12.1), shared by both canvases: a pill on
  // each segment long enough to grab and a dot on each corner, drawn in canvas units and divided
  // by the zoom so they are the same size on screen at every zoom. A segment slides sideways; a
  // corner moves both of its segments. Pointer only, like the line itself.
  import { messages } from "#lib/i18n/en.ts";

  import type { CornerHandle, RouteSegment, SegmentHandle } from "./manual-route.ts";
  import type { Point } from "./route-geometry.ts";

  let {
    segments,
    corners,
    zoom,
    onSegmentPointerDown,
    onCornerPointerDown,
  }: {
    segments: SegmentHandle[];
    corners: CornerHandle[];
    zoom: number;
    /** A press on a segment's pill, with where the pill was. */
    onSegmentPointerDown?: (
      event: PointerEvent,
      handle: { segment: RouteSegment },
      handleStart: Point,
    ) => void;
    /** A press on a corner's dot, with where the dot was. */
    onCornerPointerDown?: (
      event: PointerEvent,
      handle: { corner: CornerHandle },
      handleStart: Point,
    ) => void;
  } = $props();
</script>

{#each segments as handle (JSON.stringify(handle.segment))}
  <span
    aria-hidden="true"
    data-canvas-control
    data-line-segment={handle.orientation}
    title={messages.moveRelationshipSegment}
    class="nopan pointer-events-auto absolute z-20 rounded-full border border-blueprint bg-card shadow-sm hover:bg-blueprint-soft"
    style="left: {handle.center.x}px; top: {handle.center.y}px; width: {(handle.orientation ===
    'horizontal'
      ? 16
      : 6) / zoom}px; height: {(handle.orientation === 'horizontal' ? 6 : 16) /
      zoom}px; transform: translate(-50%, -50%); cursor: {handle.orientation === 'horizontal'
      ? 'ns-resize'
      : 'ew-resize'};"
    onpointerdown={(event) =>
      onSegmentPointerDown?.(event, { segment: handle.segment }, handle.center)}
  ></span>
{/each}
{#each corners as corner, cornerIndex (cornerIndex)}
  <span
    aria-hidden="true"
    data-canvas-control
    data-line-corner
    title={messages.moveRelationshipCorner}
    class="nopan pointer-events-auto absolute z-20 rounded-full border-blueprint bg-card shadow-sm hover:scale-125"
    style="cursor: move; left: {corner.point.x}px; top: {corner.point.y}px; width: {8 /
      zoom}px; height: {8 / zoom}px; transform: translate(-50%, -50%); border-width: {1.5 /
      zoom}px;"
    onpointerdown={(event) => onCornerPointerDown?.(event, { corner }, corner.point)}
  ></span>
{/each}
