<script lang="ts">
  // The plain lines layer (PF-01.4): below 25% from 500 lines built, a line has no ends, no
  // label and takes no pointer, so the lines that are not highlighted (CV-09) and whose tables no
  // gesture holds are drawn here, one path each on one SVG in Svelte Flow's back layer, under the
  // edges and the tables, in diagram units: the viewport's own transform moves them, so a pan
  // step does no work for them, and Svelte Flow mounts no table for a line it does not hold.
  // Each path is the line `RelationshipLine` draws there: the edge's route (`plainLinePath`),
  // 1.5 px in the muted color at 70% or in the line's own color (RL-13.2), dimmed with its tables
  // in focus mode (CV-21). Only the
  // lines near the view are drawn, and that set changes only when the view leaves the area the
  // drawn lines cover.
  import { ViewportPortal } from "@xyflow/svelte";
  import { untrack } from "svelte";

  import { useCanvasState } from "./canvas-state.svelte.ts";
  import { plainLinePath, type PlainLine } from "./flow-elements.ts";
  import type { Box } from "./relationship-route.ts";
  import type { ScreenView } from "./table-rectangles.ts";

  type Props = {
    plainLines: readonly PlainLine[];
    view: ScreenView;
  };

  let { plainLines, view }: Props = $props();

  const canvas = useCanvasState();

  /** How far past each side of the view lines are drawn, as a share of the view's size. */
  const drawnAreaMargin = 0.5;

  /** The area, in diagram units, whose lines are drawn; null while the view has no size. */
  let drawnArea = $state.raw<Box | null>(null);

  /** The part of the diagram the view shows, in diagram units. */
  function visibleAreaOf(screenView: ScreenView): Box | null {
    if (screenView.width <= 0 || screenView.height <= 0 || screenView.zoom <= 0) {
      return null;
    }
    const left = -screenView.x / screenView.zoom;
    const top = -screenView.y / screenView.zoom;
    return {
      left,
      right: left + screenView.width / screenView.zoom,
      top,
      bottom: top + screenView.height / screenView.zoom,
    };
  }

  function contains(outer: Box, inner: Box): boolean {
    return (
      outer.left <= inner.left &&
      outer.right >= inner.right &&
      outer.top <= inner.top &&
      outer.bottom >= inner.bottom
    );
  }

  function meets(first: Box, second: Box): boolean {
    return (
      first.left <= second.right &&
      first.right >= second.left &&
      first.top <= second.bottom &&
      first.bottom >= second.top
    );
  }

  /** The visible area with the margin on every side. */
  function grownArea(visibleArea: Box): Box {
    const marginX = (visibleArea.right - visibleArea.left) * drawnAreaMargin;
    const marginY = (visibleArea.bottom - visibleArea.top) * drawnAreaMargin;
    return {
      left: visibleArea.left - marginX,
      right: visibleArea.right + marginX,
      top: visibleArea.top - marginY,
      bottom: visibleArea.bottom + marginY,
    };
  }

  // A new drawn area only when the view leaves the current one, or has zoomed in so far that
  // the area is much larger than it: most pan steps change nothing here.
  $effect(() => {
    const visibleArea = visibleAreaOf(view);
    untrack(() => {
      if (!visibleArea) {
        drawnArea = null;
        return;
      }
      const isTooLarge =
        drawnArea !== null &&
        (drawnArea.right - drawnArea.left) / (visibleArea.right - visibleArea.left) > 4;
      if (!drawnArea || isTooLarge || !contains(drawnArea, visibleArea)) {
        drawnArea = grownArea(visibleArea);
      }
    });
  });

  const drawnLines = $derived.by(() => {
    const area = drawnArea;
    return area ? plainLines.filter((plainLine) => meets(plainLine.bounds, area)) : [];
  });
</script>

<ViewportPortal target="back" class="pointer-events-none absolute top-0 left-0">
  <svg
    aria-hidden="true"
    class="absolute top-0 left-0 overflow-visible text-muted-foreground/70"
    data-testid="plain-lines"
    data-drawn-lines={drawnLines.length}
  >
    {#each drawnLines as plainLine (plainLine.id)}
      {@const isDimmed =
        canvas.isDimmed(plainLine.relationship.from.table_id) ||
        canvas.isDimmed(plainLine.relationship.to.table_id)}
      {@const change = canvas.changeOf("relationship", plainLine.id)}
      {@const isColored =
        change !== undefined || (plainLine.relationship.color && !canvas.changeMarks)}
      <path
        d={plainLinePath(plainLine)}
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        class="relationship-line transition-opacity {isDimmed ? 'opacity-20' : ''}"
        style={isColored
          ? `color: ${canvas.colorOf("relationship", plainLine.id, plainLine.relationship.color)};`
          : undefined}
        data-plain-line={plainLine.id}
        data-line-color={isColored ? "" : undefined}
        data-change={change}
        data-dimmed={isDimmed ? "" : undefined}
      />
    {/each}
  </svg>
</ViewportPortal>
