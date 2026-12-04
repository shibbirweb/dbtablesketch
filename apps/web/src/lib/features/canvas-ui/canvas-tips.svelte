<script lang="ts">
  // First-run tips (CV-24), shared by both canvases: an empty diagram says how to start, with
  // a Table button and the keyboard shortcuts. Each canvas decides when it shows (no tables, not
  // hidden) and what the buttons run; hiding it is remembered in LayoutState.
  import Table2Icon from "@lucide/svelte/icons/table-2";
  import XIcon from "@lucide/svelte/icons/x";

  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    onAddTable: () => void;
    onShowShortcuts: () => void;
    onHide: () => void;
  };

  let { onAddTable, onShowShortcuts, onHide }: Props = $props();
</script>

<div
  data-canvas-control
  data-empty-canvas-tips
  role="region"
  aria-label={messages.canvasTips.title}
  class="absolute top-1/2 left-1/2 z-20 w-[min(92%,24rem)] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-popover p-4 text-sm text-popover-foreground shadow-lg"
>
  <div class="mb-2 flex items-center justify-between gap-2">
    <h2 class="text-base font-semibold">{messages.canvasTips.title}</h2>
    <button
      type="button"
      class="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      aria-label={messages.canvasTips.dismiss}
      onclick={onHide}
    >
      <XIcon aria-hidden="true" class="size-4" />
    </button>
  </div>
  <ul class="space-y-1.5 text-muted-foreground">
    {#each messages.canvasTips.tips as tip (tip)}
      <li class="flex gap-2"><span aria-hidden="true" class="text-blueprint">•</span>{tip}</li>
    {/each}
  </ul>
  <div class="mt-3 flex flex-wrap gap-2">
    <button
      type="button"
      class="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      onclick={onAddTable}
    >
      <Table2Icon aria-hidden="true" class="size-3.5" />{messages.addTable}
    </button>
    <button
      type="button"
      class="inline-flex h-8 items-center rounded-md border px-3 text-sm hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      onclick={onShowShortcuts}
    >
      {messages.canvasTips.shortcuts}
    </button>
  </div>
</div>
