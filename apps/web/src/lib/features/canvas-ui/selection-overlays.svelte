<script lang="ts">
  // What the canvas draws over the tables while selecting and moving (the design preview's): the
  // dashed snap guides of a dragged table (CV-14.3) and the lasso box (SE-01.2). Drawn in diagram
  // units inside the zoomed layer, with lines one screen pixel wide at any zoom. Shared by both
  // canvases: the preview draws it in its scaled layer, the real canvas in a Svelte Flow
  // viewport portal.
  import type { AlignmentGuide } from "./alignment-guides.ts";
  import type { LassoBox } from "./lasso.ts";

  let {
    guides,
    lasso,
    zoom,
  }: { guides: readonly AlignmentGuide[]; lasso: LassoBox | null; zoom: number } = $props();
</script>

{#each guides as guide (guide.orientation)}
  <div
    data-alignment-guide={guide.orientation}
    aria-hidden="true"
    class="pointer-events-none absolute z-40 border-dashed border-(--table-rose)"
    style={guide.orientation === "vertical"
      ? `left: ${guide.position}px; top: ${guide.start}px; height: ${guide.end - guide.start}px; border-left-width: ${1 / zoom}px;`
      : `top: ${guide.position}px; left: ${guide.start}px; width: ${guide.end - guide.start}px; border-top-width: ${1 / zoom}px;`}
  ></div>
{/each}

{#if lasso}
  <div
    data-lasso
    aria-hidden="true"
    class="pointer-events-none absolute z-40 rounded-[2px] border-blueprint bg-blueprint/10"
    style="left: {lasso.x}px; top: {lasso.y}px; width: {lasso.width}px; height: {lasso.height}px; border-width: {1 /
      zoom}px; border-style: dashed;"
  ></div>
{/if}
