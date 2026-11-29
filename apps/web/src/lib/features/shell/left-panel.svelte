<script lang="ts">
  // The left panel (NV-01): Tables and Inspector tabs, resizable by dragging its edge or with the
  // arrow keys on the edge, toggled with Ctrl/Cmd+Shift+\. Width, open state and tab are
  // remembered by the editor state.
  import {
    leftPanelMaximumWidth,
    leftPanelMinimumWidth,
    useEditorPreviewState,
  } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import type { LeftPanelTab } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import type { SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import InspectorPanel from "#lib/features/inspector/inspector-panel.svelte";
  import TablesPanel from "#lib/features/tables-panel/tables-panel.svelte";
  import { messages } from "#lib/i18n/en.ts";

  let { tables }: { tables: SampleTable[] } = $props();

  const editor = useEditorPreviewState();
  const tabs: LeftPanelTab[] = ["tables", "inspector"];
  const tabLabels: Record<LeftPanelTab, string> = {
    tables: messages.tablesTab,
    inspector: messages.inspectorTab,
  };
  let resizeStart: { pointerX: number; width: number } | null = null;

  function selectTabWithKeyboard(event: KeyboardEvent) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }
    event.preventDefault();
    const nextTab = editor.leftPanelTab === "tables" ? "inspector" : "tables";
    editor.setLeftPanelTab(nextTab);
    document.getElementById(`left-panel-tab-${nextTab}`)?.focus();
  }

  function startResize(event: PointerEvent) {
    resizeStart = { pointerX: event.clientX, width: editor.leftPanelWidth };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function moveResize(event: PointerEvent) {
    if (!resizeStart) {
      return;
    }
    editor.setLeftPanelWidth(resizeStart.width + event.clientX - resizeStart.pointerX);
  }

  function resizeWithKeyboard(event: KeyboardEvent) {
    const step = event.shiftKey ? 48 : 16;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      editor.setLeftPanelWidth(editor.leftPanelWidth - step);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      editor.setLeftPanelWidth(editor.leftPanelWidth + step);
    }
  }
</script>

<aside
  aria-label={messages.leftPanelTabs}
  class="relative flex h-full shrink-0 flex-col border-r bg-card max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:z-20 max-md:w-[min(85vw,340px)]! max-md:shadow-xl"
  style="width: {editor.leftPanelWidth}px;"
>
  <div
    role="tablist"
    aria-label={messages.leftPanelTabs}
    class="flex h-10 shrink-0 items-end gap-1 border-b px-2"
  >
    {#each tabs as tab (tab)}
      {@const isActive = editor.leftPanelTab === tab}
      <button
        type="button"
        role="tab"
        id="left-panel-tab-{tab}"
        aria-selected={isActive}
        aria-controls="left-panel-{tab}"
        tabindex={isActive ? 0 : -1}
        onclick={() => editor.setLeftPanelTab(tab)}
        onkeydown={selectTabWithKeyboard}
        class="-mb-px border-b-2 border-transparent px-2.5 pb-2 text-sm text-muted-foreground hover:text-foreground aria-selected:border-blueprint aria-selected:font-medium aria-selected:text-foreground"
      >
        {tabLabels[tab]}
      </button>
    {/each}
  </div>

  {#each tabs as tab (tab)}
    <div
      role="tabpanel"
      id="left-panel-{tab}"
      aria-labelledby="left-panel-tab-{tab}"
      hidden={editor.leftPanelTab !== tab}
      class="min-h-0 flex-1"
    >
      {#if tab === "tables"}
        <TablesPanel {tables} />
      {:else}
        <InspectorPanel {tables} />
      {/if}
    </div>
  {/each}

  <!-- A focusable separator is the WAI-ARIA window splitter, an interactive widget. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    role="separator"
    aria-orientation="vertical"
    aria-label={messages.resizeLeftPanel}
    aria-valuemin={leftPanelMinimumWidth}
    aria-valuemax={leftPanelMaximumWidth}
    aria-valuenow={editor.leftPanelWidth}
    tabindex="0"
    class="absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize after:absolute after:inset-y-0 after:left-[3px] after:w-0.5 hover:after:bg-blueprint/50 focus-visible:outline-none focus-visible:after:bg-blueprint max-md:hidden"
    onpointerdown={startResize}
    onpointermove={moveResize}
    onpointerup={() => (resizeStart = null)}
    onkeydown={resizeWithKeyboard}
  ></div>
</aside>
