<script lang="ts">
  // A line's label (RL-10.3), centred on the line's middle, as the design preview draws it. Both
  // canvases place it in diagram units: the preview in its scaled board, the real canvas in
  // Svelte Flow's viewport.
  let {
    relationshipId,
    text,
    x,
    y,
    isDimmed = false,
  }: {
    relationshipId: string;
    text: string;
    x: number;
    y: number;
    /** A line to a table focus mode dims is dimmed too (CV-21). */
    isDimmed?: boolean;
  } = $props();
</script>

<span
  data-line-label={relationshipId}
  class="pointer-events-none absolute z-10 rounded border bg-card px-1 font-mono text-[10px] leading-4 whitespace-nowrap text-muted-foreground {isDimmed
    ? 'opacity-20'
    : ''}"
  style="left: {x}px; top: {y}px; transform: translate(-50%, -50%);"
>
  {text}
</span>
