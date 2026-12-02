<script lang="ts">
  // A table group's region as the design preview draws it (GR-01, Design preview parity), shared
  // by both canvases: a dashed, tinted box with a header strip holding a folder icon in the
  // group's color, its name and its table count. A selected group's border is stronger. The
  // preview passes its header gestures, its name field and its toolbar; the real canvas draws it
  // until the groups slice gives it the same.
  import FolderIcon from "@lucide/svelte/icons/folder";
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";

  import { messages } from "#lib/i18n/en.ts";

  import { groupHeaderHeight } from "./table-geometry.ts";

  type Props = {
    id: string;
    name: string;
    /** A CSS color: `var(--table-blue)`, a hex value. */
    color: string;
    tableCount: number;
    isSelected: boolean;
    /**
     * Whether the header takes the pointer and focus (the preview's drag, rename and toolbar);
     * the real canvas draws groups only until the groups slice.
     */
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
  class="pointer-events-none rounded-xl border-2 border-dashed {extraClass}"
  style="{extraStyle} --group-color: {color}; border-color: color-mix(in oklab, var(--group-color) {isSelected
    ? 70
    : 35}%, transparent); background: color-mix(in oklab, var(--group-color) 6%, transparent);"
>
  <!-- A button when interactive; otherwise hidden from assistive tech with no tab stop. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    data-group-header={id}
    role={isInteractive ? "button" : undefined}
    tabindex={isInteractive ? 0 : undefined}
    aria-pressed={isInteractive ? isSelected : undefined}
    aria-label={isInteractive ? messages.groupLabel(name, tableCount) : undefined}
    aria-hidden={isInteractive ? undefined : "true"}
    {...headerAttributes}
    class="{isInteractive
      ? 'pointer-events-auto'
      : 'pointer-events-none'} flex cursor-grab items-center gap-1.5 rounded-t-[10px] px-3 font-mono text-[12px] font-semibold text-foreground select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:cursor-grabbing"
    style="height: {groupHeaderHeight}px; background: color-mix(in oklab, var(--group-color) 14%, transparent);"
  >
    <FolderIcon aria-hidden="true" class="size-3.5 shrink-0" style="color: var(--group-color);" />
    {#if headerContent}
      {@render headerContent()}
    {:else}
      <span class="truncate">{name}</span>
      <span class="font-normal text-muted-foreground">{tableCount}</span>
    {/if}
  </div>
  {@render children?.()}
</div>
