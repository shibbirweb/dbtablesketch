<script lang="ts">
  // A relationship line as the design preview draws it (11-ui-architecture.md, Design preview
  // parity), shared by the preview and the real canvas: the route, muted at 70% or blue when
  // highlighted (CV-09), dashed and flowing when selected (RL-04, the other way when its flow is
  // reversed, RL-04.2), and its ends by the line notation (RL-10): crow's foot or bar marks with a
  // circle on an optional end, or labels (`1`, `0..*`). Each canvas passes its own hit area (the
  // wide invisible path that takes the pointer) and anything drawn above the line. A colored line
  // (RL-13.2) draws in its color in every state; its highlight is the wider stroke and the dashes.
  import type { Snippet } from "svelte";
  import type { SVGAttributes } from "svelte/elements";

  import type { ChangeMark } from "./change-marks.ts";
  import {
    crowsFootPath,
    endLabel,
    labelPosition,
    oneMarkPath,
    optionalMarkCenter,
    type LineEnd,
    type RelationshipEnds,
  } from "./relationship-ends.ts";

  type Props = {
    path: string;
    fromEnd: LineEnd;
    toEnd: LineEnd;
    ends: RelationshipEnds;
    notation: "labels" | "crows_foot";
    /** Ends are left out at the lowest level of detail. */
    showsEnds?: boolean;
    isSelected: boolean;
    isHighlighted: boolean;
    isDimmed?: boolean;
    isFlowReversed?: boolean;
    /** What compare mode says of the line (VH-05.2). */
    change?: ChangeMark;
    /** A CSS color for the line, its ends and its end labels; unset, the line is muted. */
    color?: string;
    class?: string;
    attributes?: SVGAttributes<SVGGElement>;
    hitArea?: Snippet;
    children?: Snippet;
  };

  let {
    path,
    fromEnd,
    toEnd,
    ends,
    notation,
    showsEnds = true,
    isSelected,
    isHighlighted,
    isDimmed = false,
    isFlowReversed = false,
    change,
    color,
    class: extraClass = "",
    attributes = {},
    hitArea,
    children,
  }: Props = $props();

  const lineEnds = $derived([
    { end: fromEnd, multiplicity: ends.from, name: "from" },
    { end: toEnd, multiplicity: ends.to, name: "to" },
  ]);
</script>

<g
  {...attributes}
  data-dimmed={isDimmed ? "" : undefined}
  data-change={change}
  style={color ? `color: ${color};` : undefined}
  data-line-color={color ? "" : undefined}
  class="{color
    ? ''
    : isHighlighted
      ? 'text-blueprint'
      : 'text-muted-foreground/70'} transition-opacity {isDimmed ? 'opacity-20' : ''} {extraClass}"
>
  {@render hitArea?.()}
  <path
    d={path}
    fill="none"
    stroke="currentColor"
    stroke-width={isHighlighted ? 2 : 1.5}
    class="relationship-line pointer-events-none {isSelected
      ? 'relationship-line-selected'
      : ''} {isFlowReversed ? 'relationship-flow-reversed' : ''}"
    data-relationship-direction={isSelected ? "" : undefined}
  />
  {#if showsEnds}
    {#if notation === "labels"}
      {#each lineEnds as lineEnd (lineEnd.name)}
        {@const position = labelPosition(lineEnd.end)}
        <text
          x={position.x}
          y={position.y}
          text-anchor={position.anchor}
          class="relationship-label pointer-events-none"
          data-relationship-end={lineEnd.name}
        >
          {endLabel(lineEnd.multiplicity)}
        </text>
      {/each}
    {:else}
      {#each lineEnds as lineEnd (lineEnd.name)}
        <path
          d={lineEnd.multiplicity.isMany ? crowsFootPath(lineEnd.end) : oneMarkPath(lineEnd.end)}
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          class="pointer-events-none"
          data-relationship-end={lineEnd.name}
          data-marker={lineEnd.multiplicity.isMany ? "many" : "one"}
        />
      {/each}
      {#each lineEnds as lineEnd (lineEnd.name)}
        {#if lineEnd.multiplicity.isOptional}
          {@const center = optionalMarkCenter(lineEnd.end)}
          <circle
            cx={center.x}
            cy={center.y}
            r="3.5"
            stroke="currentColor"
            stroke-width="1.5"
            class="pointer-events-none fill-canvas"
            data-optional-mark={lineEnd.name}
          />
        {/if}
      {/each}
    {/if}
  {/if}
  {@render children?.()}
</g>

<style>
  /* The end labels (`1`, `0..*`) take the line's color on both canvases; the board's svg has no
     fill of its own. */
  .relationship-label {
    fill: currentColor;
    font:
      600 11px ui-monospace,
      monospace;
  }
</style>
