<script lang="ts">
  // A line's label (RL-10.3), centred on the line's middle, as the design preview draws it. Both
  // canvases place it in diagram units: the preview in its scaled board, the real canvas in
  // Svelte Flow's viewport. A colored line's label takes its color (RL-13.2). In compare mode the
  // sign of a changed line goes before the text, or stands alone (VH-05.2).
  import { changeSigns, type ChangeMark } from "./change-marks.ts";

  let {
    relationshipId,
    text,
    x,
    y,
    isDimmed = false,
    color,
    change,
  }: {
    relationshipId: string;
    text: string;
    x: number;
    y: number;
    /** A line to a table focus mode dims is dimmed too (CV-21). */
    isDimmed?: boolean;
    /** The line's color, a CSS color; unset, the label is muted. */
    color?: string;
    change?: ChangeMark;
  } = $props();
</script>

<span
  data-line-label={relationshipId}
  data-change={change}
  class="pointer-events-none absolute z-10 rounded border bg-card px-1 font-mono text-[10px] leading-4 whitespace-nowrap {color
    ? ''
    : 'text-muted-foreground'} {isDimmed ? 'opacity-20' : ''}"
  style="left: {x}px; top: {y}px; transform: translate(-50%, -50%);{color
    ? ` color: ${color};`
    : ''}"
>
  {#if change}
    <b>{changeSigns[change]}</b>
    <span class={change === "removed" ? "line-through" : ""}>{text}</span>
  {:else}
    {text}
  {/if}
</span>
