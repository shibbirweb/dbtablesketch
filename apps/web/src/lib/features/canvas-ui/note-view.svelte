<script lang="ts">
  // A sticky note as the design preview draws it (SN-01, Design preview parity), shared by both
  // canvases: its text on its color at its text size, a strip of tape across the top, and a
  // placeholder when it is empty. The preview passes its gestures and its text field while
  // writing; the real canvas draws notes until the notes slice makes them editable.
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";

  import { messages } from "#lib/i18n/en.ts";

  import type { ChangeMark } from "./change-marks.ts";

  type Props = {
    id: string;
    text: string;
    /** A CSS color for the paper: `var(--note-yellow)`. */
    color: string;
    fontSize: number;
    isSelected: boolean;
    /** What compare mode says of the note (VH-05.2). */
    change?: ChangeMark;
    class?: string;
    style?: string;
    attributes?: HTMLAttributes<HTMLDivElement>;
    /** Replaces the text while the note is written in. */
    editor?: Snippet;
  };

  let {
    id,
    text,
    color,
    fontSize,
    isSelected,
    change,
    class: extraClass = "",
    style: extraStyle = "",
    attributes = {},
    editor,
  }: Props = $props();
</script>

<div
  {...attributes}
  data-note-node={id}
  data-change={change}
  class="flex cursor-grab flex-col rounded-md border border-note-border p-3 leading-snug text-note-foreground shadow-sm select-none {isSelected
    ? 'ring-2 ring-blueprint/50'
    : ''} {extraClass}"
  style="{extraStyle} background: {color}; font-size: {fontSize}px;"
>
  <span
    aria-hidden="true"
    class="absolute -top-2 left-1/2 h-3.5 w-14 -translate-x-1/2 rotate-[-2deg] rounded-[2px] bg-blueprint-soft/80"
  ></span>
  {#if editor}
    {@render editor()}
  {:else if text}
    <p class="overflow-hidden whitespace-pre-wrap">{text}</p>
  {:else}
    <p class="italic opacity-70">{messages.emptyNote}</p>
  {/if}
</div>
