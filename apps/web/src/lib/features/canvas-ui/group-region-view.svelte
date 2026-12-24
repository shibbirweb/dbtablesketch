<script lang="ts">
  // A table group's region as the design preview draws it (GR-01, Design preview parity), shared
  // by both canvases: a dashed, tinted box with a header strip holding a folder icon in the
  // group's color, its name and its table count. A selected group's border is stronger. Both
  // canvases pass their header gestures, the name field and the toolbar (`group-region.svelte`).
  //
  // The dashed border is drawn as four straight sides and four small rounded corners, not as one
  // dashed rounded box (PF-01.5, owner 2026-12-04): the browser draws a dashed rounded box again
  // along its whole length for every repainted tile it crosses, which made panning a diagram
  // with large groups slow; a straight side is drawn only where the tile is. The region keeps a
  // transparent border of the same width, so its box, tint and contents stay where they were.
  import FolderIcon from "@lucide/svelte/icons/folder";
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { messages } from "#lib/i18n/en.ts";

  import type { ChangeMark } from "./change-marks.ts";
  import { groupHeaderHeight } from "./table-geometry.ts";

  type Props = {
    id: string;
    name: string;
    /** A CSS color: `var(--table-blue)`, a hex value. */
    color: string;
    tableCount: number;
    isSelected: boolean;
    /** What compare mode says of the group (VH-05.2). */
    change?: ChangeMark;
    /** Whether the header takes the pointer and focus (the drag, rename and toolbar). */
    isInteractive?: boolean;
    class?: string;
    style?: string;
    headerAttributes?: HTMLAttributes<HTMLDivElement>;
    /** Replaces the name and count, for the name field while renaming. */
    headerContent?: Snippet;
    /** Drawn inside the region after the header (the group toolbar). */
    children?: Snippet;
  };

  let {
    id,
    name,
    color,
    tableCount,
    isSelected,
    change,
    isInteractive = true,
    class: extraClass = "",
    style: extraStyle = "",
    headerAttributes = {},
    headerContent,
    children,
  }: Props = $props();
</script>

<div
  data-group-region={id}
  data-change={change}
  class="pointer-events-none rounded-xl border-2 border-transparent {extraClass}"
  style="{extraStyle} --group-color: {color}; --group-border-color: color-mix(in oklab, var(--group-color) {isSelected
    ? 70
    : 35}%, transparent); background: color-mix(in oklab, var(--group-color) 6%, transparent);"
>
  <!-- The border: straight dashed sides between rounded corners of the box's radius (12px). -->
  <div data-group-border aria-hidden="true" class="group-border">
    <div class="group-border-top"></div>
    <div class="group-border-right"></div>
    <div class="group-border-bottom"></div>
    <div class="group-border-left"></div>
    <div class="group-border-corner group-border-top-left"></div>
    <div class="group-border-corner group-border-top-right"></div>
    <div class="group-border-corner group-border-bottom-right"></div>
    <div class="group-border-corner group-border-bottom-left"></div>
  </div>
  <!-- A button when interactive; otherwise hidden from assistive tech with no tab stop. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    data-group-header={id}
    role={isInteractive ? "button" : undefined}
    tabindex={isInteractive ? 0 : undefined}
    aria-pressed={isInteractive ? isSelected : undefined}
    aria-label={isInteractive
      ? editorMessages.withChange(messages.groupLabel(name, tableCount), change)
      : undefined}
    aria-hidden={isInteractive ? undefined : "true"}
    {...headerAttributes}
    class="{isInteractive
      ? 'pointer-events-auto'
      : 'pointer-events-none'} nodrag nopan flex cursor-grab items-center gap-1.5 rounded-t-[10px] px-3 font-mono text-[12px] font-semibold text-foreground select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:cursor-grabbing"
    style="height: {groupHeaderHeight}px; background: color-mix(in oklab, var(--group-color) 14%, transparent);"
  >
    <FolderIcon aria-hidden="true" class="size-3.5 shrink-0" style="color: var(--group-color);" />
    {#if headerContent}
      {@render headerContent()}
    {:else}
      <span class="truncate" data-group-name>{name}</span>
      <span class="font-normal text-muted-foreground">{tableCount}</span>
    {/if}
  </div>
  {@render children?.()}
</div>

<style>
  /* Over the region's border box (the region's own border is transparent). The sides are drawn
     as fills, a 6px dash and a 4px gap (the browser's dashes for a 2px border), stretched so a
     whole number fits and each side starts and ends with a dash: a dashed line stroked by the
     browser is anti-aliased differently by the two canvases (CV-19), a fill is not. */
  .group-border {
    position: absolute;
    inset: -2px;
    pointer-events: none;
    --group-border-radius: 12px;
    --group-border-width: 2px;
    --group-border-dash: 6px;
    --group-border-gap: 4px;
  }
  .group-border > div {
    position: absolute;
  }
  /* One gap more is laid out past each side's end and cut off, so the last dash ends the side. */
  .group-border-top,
  .group-border-bottom {
    left: var(--group-border-radius);
    right: var(--group-border-radius);
    height: var(--group-border-width);
    padding-right: var(--group-border-gap);
    margin-right: calc(-1 * var(--group-border-gap));
    background: linear-gradient(
        to right,
        var(--group-border-color) var(--group-border-dash),
        transparent var(--group-border-dash)
      )
      0 0 / calc(var(--group-border-dash) + var(--group-border-gap)) 100% round no-repeat
      padding-box content-box;
  }
  .group-border-right,
  .group-border-left {
    top: var(--group-border-radius);
    bottom: var(--group-border-radius);
    width: var(--group-border-width);
    padding-bottom: var(--group-border-gap);
    margin-bottom: calc(-1 * var(--group-border-gap));
    background: linear-gradient(
        to bottom,
        var(--group-border-color) var(--group-border-dash),
        transparent var(--group-border-dash)
      )
      0 0 / 100% calc(var(--group-border-dash) + var(--group-border-gap)) no-repeat round
      padding-box content-box;
  }
  .group-border-top {
    top: 0;
  }
  .group-border-right {
    right: 0;
  }
  .group-border-bottom {
    bottom: 0;
  }
  .group-border-left {
    left: 0;
  }
  /* Each corner shows a quarter of a dashed ring of the border's radius. */
  .group-border-corner {
    width: var(--group-border-radius);
    height: var(--group-border-radius);
    overflow: hidden;
  }
  .group-border-corner::before {
    content: "";
    position: absolute;
    width: calc(2 * var(--group-border-radius));
    height: calc(2 * var(--group-border-radius));
    border: var(--group-border-width) dashed var(--group-border-color);
    border-radius: var(--group-border-radius);
  }
  .group-border-top-left {
    top: 0;
    left: 0;
  }
  .group-border-top-left::before {
    top: 0;
    left: 0;
  }
  .group-border-top-right {
    top: 0;
    right: 0;
  }
  .group-border-top-right::before {
    top: 0;
    right: 0;
  }
  .group-border-bottom-right {
    bottom: 0;
    right: 0;
  }
  .group-border-bottom-right::before {
    bottom: 0;
    right: 0;
  }
  .group-border-bottom-left {
    bottom: 0;
    left: 0;
  }
  .group-border-bottom-left::before {
    bottom: 0;
    left: 0;
  }
</style>
