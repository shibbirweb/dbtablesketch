<script lang="ts">
  // The right panel (NV-04): Issues and History tabs, one shown at a time, opened and closed from
  // the top bar. Its open state and tab are remembered by LayoutState. The editor passes what each
  // tab shows; History's content is only on the page while its tab is open.
  import XIcon from "@lucide/svelte/icons/x";
  import type { Snippet } from "svelte";

  import { messages } from "#lib/i18n/en.ts";
  import { useLayoutState, type RightPanelTab } from "#lib/state/layout-state.svelte.ts";

  let {
    issueCount,
    issuesTab,
    historyTab,
  }: { issueCount: number; issuesTab: Snippet; historyTab: Snippet } = $props();

  const editor = useLayoutState();
  const tabs: RightPanelTab[] = ["issues", "history"];
  const tabLabels: Record<RightPanelTab, string> = {
    issues: messages.issues,
    history: messages.historyTab,
  };

  function selectTabWithKeyboard(event: KeyboardEvent) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }
    event.preventDefault();
    const nextTab = editor.rightPanelTab === "issues" ? "history" : "issues";
    editor.setRightPanelTab(nextTab);
    document.getElementById(`right-panel-tab-${nextTab}`)?.focus();
  }
</script>

<aside
  aria-label={messages.rightPanelTabs}
  data-editor-region="right-panel"
  class="flex w-72 shrink-0 flex-col border-l bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:w-[min(85vw,300px)] max-lg:shadow-xl"
>
  <div class="flex h-10 shrink-0 items-end border-b pr-3 pl-2">
    <div role="tablist" aria-label={messages.rightPanelTabs} class="flex items-end gap-1">
      {#each tabs as tab (tab)}
        {@const isActive = editor.rightPanelTab === tab}
        <button
          type="button"
          role="tab"
          id="right-panel-tab-{tab}"
          aria-selected={isActive}
          aria-controls="right-panel-{tab}"
          tabindex={isActive ? 0 : -1}
          onclick={() => editor.setRightPanelTab(tab)}
          onkeydown={selectTabWithKeyboard}
          class="-mb-px flex items-center gap-1.5 border-b-2 border-transparent px-2.5 pb-2 text-sm text-muted-foreground hover:text-foreground aria-selected:border-blueprint aria-selected:font-medium aria-selected:text-foreground"
        >
          {tabLabels[tab]}
          {#if tab === "issues"}
            <span
              class="rounded-full bg-muted px-1.5 font-mono text-[11px] font-normal text-muted-foreground"
              data-testid="issues-tab-count"
            >
              {issueCount}
            </span>
          {/if}
        </button>
      {/each}
    </div>
    <button
      type="button"
      class="ml-auto self-center rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
      aria-label={messages.closeRightPanel}
      onclick={() => editor.setRightPanelOpen(false)}
    >
      <XIcon aria-hidden="true" class="size-4" />
    </button>
  </div>

  {#each tabs as tab (tab)}
    <div
      role="tabpanel"
      id="right-panel-{tab}"
      aria-labelledby="right-panel-tab-{tab}"
      hidden={editor.rightPanelTab !== tab}
      class="min-h-0 flex-1"
    >
      {#if tab === "issues"}
        {@render issuesTab()}
      {:else if editor.rightPanelTab === "history"}
        {@render historyTab()}
      {/if}
    </div>
  {/each}
</aside>
