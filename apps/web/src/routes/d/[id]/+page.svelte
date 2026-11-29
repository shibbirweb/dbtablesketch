<script lang="ts">
  // The editor (11-ui-architecture.md, Editor layout): top bar with the menus, the left panel
  // (Tables and Inspector), the canvas, the Issues panel and the status bar. This is the design
  // preview on sample data; the core drives it in Phase 1 (D14).
  import { page } from "$app/state";

  import PreviewCanvas from "#lib/features/canvas/preview-canvas.svelte";
  import { sampleDiagramName } from "#lib/features/diagrams/sample-diagrams.ts";
  import { provideEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import {
    sampleDiagram,
    sampleIssues,
    sampleRelationships,
    sampleTables,
  } from "#lib/features/design-preview/sample-schema.ts";
  import IssuesPanel from "#lib/features/issues/issues-panel.svelte";
  import EditorStatusBar from "#lib/features/shell/editor-status-bar.svelte";
  import EditorTopBar from "#lib/features/shell/editor-top-bar.svelte";
  import LeftPanel from "#lib/features/shell/left-panel.svelte";
  import { messages } from "#lib/i18n/en.ts";

  const diagramId = $derived(page.params.id ?? "");
  const diagramName = $derived(sampleDiagramName(diagramId) ?? messages.editorTitle(diagramId));
  const columnCount = sampleTables.reduce((total, table) => total + table.columns.length, 0);

  const editor = provideEditorPreviewState();

  function isTyping(target: EventTarget | null): boolean {
    return (
      target instanceof HTMLElement &&
      (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
    );
  }

  // Editor shortcuts (02-feature-inventory.md section 11). Canvas keys do nothing while typing
  // (NV-09); the panel toggle and search work everywhere.
  function handleShortcut(event: KeyboardEvent) {
    const hasModifier = event.metaKey || event.ctrlKey;
    if (hasModifier && event.shiftKey && event.code === "Backslash") {
      event.preventDefault();
      editor.toggleLeftPanel();
      return;
    }
    if (hasModifier && !event.shiftKey && event.key.toLowerCase() === "f") {
      event.preventDefault();
      editor.focusTableSearch();
      return;
    }
    if (hasModifier || event.altKey || isTyping(event.target)) {
      return;
    }
    if (event.key === "=" || event.key === "+") {
      editor.zoomIn();
    } else if (event.key === "-") {
      editor.zoomOut();
    } else if (event.key === "Escape") {
      editor.selectTable(null);
    }
  }
</script>

<svelte:head>
  <title>{diagramName} | {messages.appName}</title>
</svelte:head>

<svelte:window onkeydown={handleShortcut} />

<div class="flex h-dvh flex-col overflow-hidden">
  <EditorTopBar {diagramName} />

  <div class="relative flex min-h-0 flex-1">
    {#if editor.isLeftPanelOpen}
      <LeftPanel tables={sampleTables} />
    {/if}

    <main class="flex min-w-0 flex-1">
      <PreviewCanvas tables={sampleTables} relationships={sampleRelationships} />
    </main>

    {#if editor.isRightPanelOpen}
      <aside
        aria-label={messages.issues}
        class="w-72 shrink-0 border-l bg-card max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:w-[min(85vw,300px)] max-lg:shadow-xl"
      >
        <IssuesPanel issues={sampleIssues} />
      </aside>
    {/if}
  </div>

  <EditorStatusBar
    dialect={sampleDiagram.dialect}
    tableCount={sampleTables.length}
    {columnCount}
    relationshipCount={sampleRelationships.length}
    warningCount={sampleIssues.length}
  />
</div>
