<script lang="ts">
  // The Canvas / Code / Split switch (CM-02.1) in the editor's top bar and a version's bar. A phone
  // has no room for it; there the View menu lists the views.
  import { messages } from "#lib/i18n/en.ts";
  import { editorViews, type LayoutState } from "#lib/state/layout-state.svelte.ts";

  let { layout }: { layout: Pick<LayoutState, "shownView" | "setView"> } = $props();
</script>

<div
  role="group"
  aria-label={messages.viewSwitch}
  class="mr-1 hidden items-center rounded-md border bg-background p-0.5 md:flex"
>
  {#each editorViews as view (view)}
    <button
      type="button"
      aria-pressed={layout.shownView === view}
      onclick={() => layout.setView(view)}
      class="rounded-[5px] px-2.5 py-0.5 text-xs text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none aria-pressed:bg-blueprint-soft aria-pressed:font-medium aria-pressed:text-blueprint"
    >
      {messages.views[view]}
    </button>
  {/each}
</div>
