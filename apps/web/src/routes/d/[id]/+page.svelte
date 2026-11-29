<script lang="ts">
  // The editor (11-ui-architecture.md, Editor layout): top bar with the menus, the left panel
  // (Tables and Inspector), the canvas, the Issues panel and the status bar. This is the design
  // preview on an editable sample; the core drives it in Phase 1 (D14).
  import { page } from "$app/state";

  import PreviewCanvas from "#lib/features/canvas/preview-canvas.svelte";
  import {
    addColumnToSelectedTable,
    addIndexToSelectedTable,
    addNoteAtViewCenter,
    addTableAtViewCenter,
    deleteSelection,
    groupSelection,
  } from "#lib/features/design-preview/editor-actions.ts";
  import { provideEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import { providePreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import { diagramIssues } from "#lib/features/design-preview/preview-issues.ts";
  import { sampleDiagram } from "#lib/features/design-preview/sample-schema.ts";
  import { sampleDiagramName } from "#lib/features/diagrams/sample-diagrams.ts";
  import ExportDialog from "#lib/features/import-export/export-dialog.svelte";
  import IssuesPanel from "#lib/features/issues/issues-panel.svelte";
  import EditorStatusBar from "#lib/features/shell/editor-status-bar.svelte";
  import EditorTopBar from "#lib/features/shell/editor-top-bar.svelte";
  import LeftPanel from "#lib/features/shell/left-panel.svelte";
  import { messages } from "#lib/i18n/en.ts";

  const diagramId = $derived(page.params.id ?? "");
  const diagramName = $derived(sampleDiagramName(diagramId) ?? messages.editorTitle(diagramId));

  const editor = provideEditorPreviewState();
  const diagram = providePreviewDiagram();
  const issues = $derived(diagramIssues(diagram));
  const columnCount = $derived(
    diagram.tables.reduce((total, table) => total + table.columns.length, 0),
  );

  function isTyping(target: EventTarget | null): boolean {
    return (
      target instanceof HTMLElement &&
      (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
    );
  }

  function isInMenuOrDialog(target: EventTarget | null): boolean {
    return target instanceof HTMLElement && target.closest("[role=menu], [role=dialog]") !== null;
  }

  // Editor shortcuts (02-feature-inventory.md section 11). Canvas keys do nothing while typing
  // or in a menu (NV-09); the panel toggle, search, export, add column and add index work everywhere.
  function handleShortcut(event: KeyboardEvent) {
    const hasModifier = event.metaKey || event.ctrlKey;
    const isTypingNow = isTyping(event.target);
    if (isInMenuOrDialog(event.target)) {
      return;
    }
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
    if (hasModifier && !event.shiftKey && event.key.toLowerCase() === "e") {
      event.preventDefault();
      editor.openExport();
      return;
    }
    if (hasModifier && event.key === "Enter" && !isTypingNow) {
      event.preventDefault();
      addColumnToSelectedTable(editor, diagram);
      return;
    }
    if (hasModifier && event.key === "'") {
      event.preventDefault();
      addIndexToSelectedTable(editor, diagram);
      return;
    }
    if (isTypingNow) {
      return;
    }
    if (hasModifier && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) {
        diagram.redo();
      } else {
        diagram.undo();
      }
      return;
    }
    if (hasModifier && event.key.toLowerCase() === "y") {
      event.preventDefault();
      diagram.redo();
      return;
    }
    if (hasModifier && event.key.toLowerCase() === "g") {
      event.preventDefault();
      groupSelection(editor, diagram);
      return;
    }
    if (hasModifier && event.key === "0") {
      event.preventDefault();
      editor.resetZoom();
      return;
    }
    if (event.altKey && event.code === "KeyM") {
      event.preventDefault();
      editor.toggleMinimap();
      return;
    }
    if (hasModifier || event.altKey) {
      return;
    }
    runCanvasKey(event);
  }

  function runCanvasKey(event: KeyboardEvent) {
    const canvasKeys: Record<string, () => void> = {
      "=": () => editor.zoomIn(),
      "+": () => editor.zoomIn(),
      "-": () => editor.zoomOut(),
      "!": () => editor.fitToView(),
      t: () => addTableAtViewCenter(editor, diagram),
      n: () => addNoteAtViewCenter(editor, diagram),
      v: () => (editor.tool = "select"),
      h: () => (editor.tool = "pan"),
      Delete: () => deleteSelection(editor, diagram),
      Backspace: () => deleteSelection(editor, diagram),
      Escape: () => {
        if (editor.selection?.kind === "relationship") {
          editor.closeRelationship();
        } else {
          editor.select(null);
        }
      },
      F2: () => {
        if (editor.selectedTableId) {
          editor.tableToRename = editor.selectedTableId;
          editor.showLeftPanelTab("tables");
        }
      },
    };
    const isInsideButton =
      event.target instanceof HTMLElement && event.target.closest("button, [role=button]") !== null;
    if (isInsideButton && (event.key === "Delete" || event.key === "Backspace")) {
      // A focused table or note on the canvas still deletes; other buttons do not.
      const isCanvasObject = (event.target as HTMLElement).closest(
        "[data-table-node], [data-note-node]",
      );
      if (!isCanvasObject) {
        return;
      }
    }
    const runKey = canvasKeys[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (runKey) {
      event.preventDefault();
      runKey();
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
      <LeftPanel />
    {/if}

    <main class="flex min-w-0 flex-1">
      <PreviewCanvas />
    </main>

    {#if editor.isRightPanelOpen}
      <aside
        aria-label={messages.issues}
        class="w-72 shrink-0 border-l bg-card max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:w-[min(85vw,300px)] max-lg:shadow-xl"
      >
        <IssuesPanel {issues} />
      </aside>
    {/if}
  </div>

  <EditorStatusBar
    dialect={sampleDiagram.dialect}
    tableCount={diagram.tables.length}
    {columnCount}
    relationshipCount={diagram.relationships.length}
    warningCount={issues.length}
  />

  <ExportDialog {diagramName} />

  <p class="sr-only" aria-live="polite">{diagram.announcement}</p>
</div>
