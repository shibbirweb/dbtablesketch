<script lang="ts">
  // The dot grid (CV-02.3), shared by both canvases: a dot every 24 diagram units, one on the
  // diagram's 0, 0, scaling with the zoom (unlike the blueprint lines, which keep their size on
  // screen), in the theme's grid color. Each canvas places it behind its diagram and passes
  // where the diagram's 0, 0 is on screen, so both draw the same dots. The dots' place is kept
  // on whole device pixels (#424), so a pan moves them by whole pixels.
  import { devicePixelRatio } from "svelte/reactivity/window";

  type Props = {
    zoom: number;
    /** The screen x of the diagram's 0, 0, from the grid's left edge. */
    originX: number;
    /** The screen y of the diagram's 0, 0, from the grid's top edge. */
    originY: number;
  };

  let { zoom, originX, originY }: Props = $props();

  /** Diagram units between dots, the blueprint lines' fine step. */
  const dotGap = 24;
  /** A dot's width in diagram units. */
  const dotDiameter = 1.5;

  const componentId = $props.id();
  const patternId = `dot-grid-${componentId}`;
  const gapOnScreen = $derived(dotGap * zoom);
  const radiusOnScreen = $derived((dotDiameter / 2) * zoom);

  function onWholePixels(value: number): number {
    const pixelRatio = (devicePixelRatio.current ?? 1) > 0 ? (devicePixelRatio.current ?? 1) : 1;
    return Math.round(value * pixelRatio) / pixelRatio;
  }

  // The pattern's tile starts half a gap before a dot, so one dot sits on the diagram's 0, 0.
  const patternX = $derived(onWholePixels(originX) - gapOnScreen / 2);
  const patternY = $derived(onWholePixels(originY) - gapOnScreen / 2);
</script>

<svg aria-hidden="true" class="pointer-events-none absolute inset-0 size-full" data-dot-grid>
  <pattern
    id={patternId}
    patternUnits="userSpaceOnUse"
    x={patternX}
    y={patternY}
    width={gapOnScreen}
    height={gapOnScreen}
  >
    <circle
      cx={gapOnScreen / 2}
      cy={gapOnScreen / 2}
      r={radiusOnScreen}
      style="fill: var(--grid-dot);"
    />
  </pattern>
  <rect width="100%" height="100%" fill="url(#{patternId})" />
</svg>
