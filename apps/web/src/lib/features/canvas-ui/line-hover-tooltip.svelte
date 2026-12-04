<script lang="ts">
  // A hovered line's tooltip (RL-04.3), just right of and below the pointer, as the design
  // preview draws it. `left` and `top` are the pointer's place in the element it is drawn in.
  import { lineHoverTooltipOffset } from "./line-hover.ts";

  let { text, left, top }: { text: string; left: number; top: number } = $props();
</script>

<div
  role="tooltip"
  data-line-hover-label
  class="pointer-events-none absolute z-40 rounded-md border bg-popover px-2 py-1 font-mono text-[11.5px] whitespace-nowrap text-popover-foreground shadow-md"
  style="left: {left + lineHoverTooltipOffset}px; top: {top + lineHoverTooltipOffset}px;"
>
  {text}
</div>
