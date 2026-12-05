<script lang="ts">
  // Presentation mode's drawings on the canvas (feature 5), in diagram coordinates inside the
  // diagram layer, so they pan and zoom with the tables: pen and highlighter strokes, arrows,
  // boxes and the laser's fading trail. Pointer events pass through; the canvas draws.
  import {
    type DrawingColorName,
    type DrawingStroke,
    laserTrailLifetime,
    type Point,
    type StrokeSize,
    textLineHeight,
  } from "./presentation-drawing.svelte.ts";

  type Props = {
    strokes: DrawingStroke[];
    draftStroke: DrawingStroke | null;
    laserTrail: (Point & { time: number })[];
    /** For the laser dot, which keeps its size on screen. */
    zoom: number;
    now: number;
    /** A text open for editing is drawn by its field instead. */
    editingStrokeId: string | null;
    /** The laser follows the chosen color and size. */
    laserColor: DrawingColorName;
    laserSize: StrokeSize;
  };

  let {
    strokes,
    draftStroke,
    laserTrail,
    zoom,
    now,
    editingStrokeId,
    laserColor,
    laserSize,
  }: Props = $props();

  /** The laser dot's radius and its trail's width on screen, in pixels, by size. */
  const laserDotRadius: Record<StrokeSize, number> = { thin: 4, medium: 6, thick: 10 };
  const laserTrailWidth: Record<StrokeSize, number> = { thin: 2, medium: 4, thick: 8 };

  const colorTokens: Record<DrawingColorName, string> = {
    red: "var(--table-rose)",
    blue: "var(--table-blue)",
    green: "var(--table-green)",
    amber: "var(--table-amber)",
    ink: "var(--foreground)",
  };

  function polyline(points: Point[]): string {
    const [first, ...rest] = points;
    if (!first) {
      return "";
    }
    // A single click draws a dot: a zero-length segment with a round cap.
    const tail = rest.length > 0 ? rest : [first];
    return `M${first.x} ${first.y} ${tail.map((point) => `L${point.x} ${point.y}`).join(" ")}`;
  }

  /** The two sides of an arrowhead at the end of a straight arrow. */
  function arrowHead(stroke: DrawingStroke): string {
    const [start, end] = stroke.points;
    if (!start || !end) {
      return "";
    }
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const headLength = stroke.width * 3 + 8 / zoom;
    const side = (offset: number) => ({
      x: end.x - headLength * Math.cos(angle + offset),
      y: end.y - headLength * Math.sin(angle + offset),
    });
    const left = side(Math.PI / 7);
    const right = side(-Math.PI / 7);
    return `M${left.x} ${left.y} L${end.x} ${end.y} L${right.x} ${right.y}`;
  }

  const visibleStrokes = $derived(draftStroke ? [...strokes, draftStroke] : strokes);
  const laserDot = $derived(laserTrail.at(-1));
</script>

<svg
  data-presentation-drawings
  class="pointer-events-none absolute top-0 left-0 z-40 overflow-visible"
  width="1"
  height="1"
  fill="none"
  aria-hidden="true"
>
  {#each visibleStrokes as stroke (stroke.id)}
    {@const color = colorTokens[stroke.color]}
    {#if stroke.tool === "text"}
      {#if stroke.id !== editingStrokeId}
        {@const [anchor] = stroke.points}
        <text
          data-drawing="text"
          x={anchor?.x ?? 0}
          y={anchor?.y ?? 0}
          fill={color}
          font-size={stroke.width}
          font-weight="600"
          dominant-baseline="hanging"
          class="font-sans"
        >
          {#each (stroke.text ?? "").split("\n") as line, lineIndex (lineIndex)}
            <tspan x={anchor?.x ?? 0} dy={lineIndex === 0 ? 0 : stroke.width * textLineHeight}
              >{line || " "}</tspan
            >
          {/each}
        </text>
      {/if}
    {:else if stroke.tool === "box"}
      {@const [start, end] = stroke.points}
      {#if start && end}
        <rect
          data-drawing={stroke.tool}
          x={Math.min(start.x, end.x)}
          y={Math.min(start.y, end.y)}
          width={Math.abs(end.x - start.x)}
          height={Math.abs(end.y - start.y)}
          rx={4 / zoom}
          stroke={color}
          stroke-width={stroke.width}
        />
      {/if}
    {:else if stroke.tool === "arrow"}
      <g data-drawing={stroke.tool} stroke={color} stroke-width={stroke.width}>
        <path d={polyline(stroke.points)} stroke-linecap="round" />
        <path d={arrowHead(stroke)} stroke-linecap="round" stroke-linejoin="round" />
      </g>
    {:else}
      <path
        data-drawing={stroke.tool}
        d={polyline(stroke.points)}
        stroke={color}
        stroke-width={stroke.width}
        stroke-linecap="round"
        stroke-linejoin="round"
        opacity={stroke.tool === "highlighter" ? 0.35 : 1}
      />
    {/if}
  {/each}

  {#each laserTrail.slice(1) as trailPoint, index (trailPoint.time)}
    {@const previous = laserTrail[index]}
    {#if previous}
      <line
        x1={previous.x}
        y1={previous.y}
        x2={trailPoint.x}
        y2={trailPoint.y}
        stroke={colorTokens[laserColor]}
        stroke-width={laserTrailWidth[laserSize] / zoom}
        stroke-linecap="round"
        opacity={Math.max(0, 1 - (now - trailPoint.time) / laserTrailLifetime) * 0.8}
      />
    {/if}
  {/each}
  {#if laserDot}
    <circle
      data-laser-dot
      data-laser-color={laserColor}
      cx={laserDot.x}
      cy={laserDot.y}
      r={laserDotRadius[laserSize] / zoom}
      fill={colorTokens[laserColor]}
      style="filter: drop-shadow(0 0 {laserDotRadius[laserSize] / zoom}px {colorTokens[
        laserColor
      ]});"
    />
  {/if}
</svg>
