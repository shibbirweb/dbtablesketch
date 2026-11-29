<script lang="ts">
  // The editor (11-ui-architecture.md, Editor layout): top bar with the menus, the left panel
  // (Tables and Inspector), the canvas, the Issues panel and the status bar. A saved or opened
  // diagram is loaded into the core (CoreSession) and its storage controller: the title, saved
  // state, status bar counts, Open, Save and Save to file work on it (PG-08, PG-09). The canvas
  // and panels still render the design preview's sample until the real canvas replaces them;
  // the sample diagram itself has no core and is never saved. One tab edits a diagram at a time
  // (PG-08.6), and leaving with unsaved changes asks first (PG-08.4).
  import type { Dialect } from "@dbtablesketch/core-protocol";
  import { onDestroy, onMount } from "svelte";

  import { beforeNavigate, goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { appVersion } from "#lib/app-info.ts";
  import { startCoreWorker } from "#lib/core";
  import { currentTimeIso } from "#lib/features/diagrams/saved-time.ts";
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
  import { createDiagramCommands } from "#lib/features/diagrams/create-diagram-commands.ts";
  import { provideDiagramCommands } from "#lib/features/diagrams/diagram-commands.ts";
  import DiagramSettingsDialog from "#lib/features/diagrams/diagram-settings-dialog.svelte";
  import {
    DiagramStorageController,
    provideDiagramStorageController,
  } from "#lib/features/diagrams/diagram-storage-controller.svelte.ts";
  import { DiagramTabLock } from "#lib/features/diagrams/diagram-tab-lock.svelte.ts";
  import FileDropTarget from "#lib/features/diagrams/file-drop-target.svelte";
  import LeaveWithoutSavingDialog from "#lib/features/diagrams/leave-without-saving-dialog.svelte";
  import { openFileInEditor } from "#lib/features/diagrams/open-file-command.ts";
  import { useOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import { sampleDiagramName } from "#lib/features/diagrams/sample-diagrams.ts";
  import { describeSavedTime } from "#lib/features/diagrams/saved-time.ts";
  import ExportDialog from "#lib/features/import-export/export-dialog.svelte";
  import IssuesPanel from "#lib/features/issues/issues-panel.svelte";
  import EditorStatusBar from "#lib/features/shell/editor-status-bar.svelte";
  import EditorTopBar from "#lib/features/shell/editor-top-bar.svelte";
  import LeftPanel from "#lib/features/shell/left-panel.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { CoreSession, provideCoreSession } from "#lib/state/core-session.svelte.ts";
  import type { OpenedFile } from "#lib/storage/file-storage.ts";
  import { useAppStorage } from "#lib/storage/storage-context.ts";

  // The route re-creates this component for every diagram id ({#key}), so the id is fixed here.
  let { diagramId }: { diagramId: string } = $props();
  // svelte-ignore state_referenced_locally
  const sampleName = sampleDiagramName(diagramId);

  const storage = useAppStorage();
  const handOff = useOpenedFileHandOff();
  const session = sampleName === undefined ? new CoreSession(startCoreWorker()) : null;
  const controller = session
    ? new DiagramStorageController({
        session,
        storage: storage.diagrams,
        files: storage.files,
        recoveryDrafts: storage.recoveryDrafts,
      })
    : null;
  // svelte-ignore state_referenced_locally
  const tabLock = session ? new DiagramTabLock(diagramId) : null;
  if (session && controller) {
    provideCoreSession(session);
    provideDiagramStorageController(controller);
  }
  let isSettingsOpen = $state(false);
  const diagramCommands = provideDiagramCommands(
    createDiagramCommands({
      controller,
      session,
      startSession: async () => {
        const copySession = new CoreSession(startCoreWorker());
        await copySession.start(appVersion);
        return copySession;
      },
      diagrams: storage.diagrams,
      files: storage.files,
      handOff,
      // svelte-ignore state_referenced_locally
      diagramId,
      isReadOnly: () => (session?.isReadOnly ?? false) || !(tabLock?.isEditingHere ?? true),
      openSettings: () => (isSettingsOpen = true),
      openDiagram: (copyId) => goto(resolve("/d/[id]", { id: copyId })),
      now: currentTimeIso,
    }),
  );

  const diagramName = $derived(
    sampleName ??
      (controller?.status === "ready" ? controller.diagramName : messages.editorTitle(diagramId)),
  );

  const editor = provideEditorPreviewState();
  const diagram = providePreviewDiagram();
  const issues = $derived(diagramIssues(diagram));
  const columnCount = $derived(
    diagram.tables.reduce((total, table) => total + table.columns.length, 0),
  );

  let now = $state(new Date());
  const savedState = $derived.by(() => {
    if (!controller) {
      return messages.savedState(messages.sampleSavedWhen);
    }
    if (controller.isSaving) {
      return messages.saving.saving;
    }
    const savedText = controller.savedAt
      ? messages.savedAgo(describeSavedTime(controller.savedAt, now))
      : messages.saving.notSavedYet;
    return controller.hasUnsavedChanges
      ? `${savedText} · ${messages.saving.unsavedChanges}`
      : savedText;
  });

  onMount(() => {
    const clock = setInterval(() => (now = new Date()), 30_000);
    if (session && controller) {
      const file = handOff.take(diagramId);
      void session
        .start(appVersion)
        .then(() => (file ? controller.openFile(file) : controller.openSaved(diagramId)))
        .then(() => {
          if (controller.status === "ready") {
            return tabLock?.start();
          }
        });
    }
    return () => clearInterval(clock);
  });

  onDestroy(() => {
    tabLock?.close();
    session?.close();
  });

  // A recovery draft shortly after every change (PG-08.3), while this tab edits the diagram.
  $effect(() => {
    if (session && controller && session.isDirty && (tabLock?.isEditingHere ?? true)) {
      // Reading the revision makes every change run this again.
      void session.revision;
      controller.noteChange();
    }
  });

  function flushDraftWhenHidden() {
    if (document.visibilityState === "hidden") {
      void controller?.flushDraft();
    }
  }

  async function restoreRecoveredChanges() {
    await controller?.restoreRecoveryDraft();
    if (controller?.status === "ready") {
      toast(messages.recovery.restored);
      await tabLock?.start();
    }
  }

  /** "Edit here" (PG-08.6): take editing over, then reload what the other tab saved. */
  async function editHere() {
    if (!tabLock || !controller) {
      return;
    }
    await tabLock.takeOver();
    if (controller.savedAt) {
      await controller.openSaved(diagramId);
    }
    toast(messages.tabLock.editingHere);
  }

  // Leaving with unsaved changes (PG-08.4): the browser asks when the tab closes or reloads;
  // moving to another page of the app opens our own dialog.
  let pendingLeaveUrl = $state<URL | null>(null);
  let isLeaveConfirmed = false;

  beforeNavigate((navigation) => {
    if (!controller?.hasUnsavedChanges || isLeaveConfirmed) {
      return;
    }
    navigation.cancel();
    if (!navigation.willUnload && navigation.to) {
      pendingLeaveUrl = navigation.to.url;
    }
  });

  async function leave() {
    const url = pendingLeaveUrl;
    pendingLeaveUrl = null;
    if (url) {
      isLeaveConfirmed = true;
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- SvelteKit's own navigation target, already resolved
      await goto(url);
    }
  }

  async function saveAndLeave() {
    await diagramCommands.save();
    if (!controller?.hasUnsavedChanges) {
      await leave();
    } else {
      pendingLeaveUrl = null;
    }
  }

  function openDroppedFile(file: OpenedFile | null) {
    void openFileInEditor(file, {
      handOff,
      currentDiagramId: diagramId,
      openHere: controller ? (dropped) => controller.openFile(dropped) : undefined,
    });
  }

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
    // Open, Save and Save to file work while typing too.
    if (hasModifier && !event.altKey && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (diagramCommands.canSave()) {
        void (event.shiftKey ? diagramCommands.saveToFile() : diagramCommands.save());
      }
      return;
    }
    if (hasModifier && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "o") {
      event.preventDefault();
      void diagramCommands.open();
      return;
    }
    if (hasModifier && !event.shiftKey && !event.altKey && event.key === ",") {
      event.preventDefault();
      if (diagramCommands.canSave()) {
        diagramCommands.openSettings();
      }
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
        redo();
      } else {
        undo();
      }
      return;
    }
    if (hasModifier && event.key.toLowerCase() === "y") {
      event.preventDefault();
      redo();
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

  // A real document undoes and redoes in the core; the sample's design preview keeps its own history.
  function undo() {
    const history = diagramCommands.history;
    if (!history) {
      diagram.undo();
    } else if (history.canUndo()) {
      void history.undo();
    }
  }

  function redo() {
    const history = diagramCommands.history;
    if (!history) {
      diagram.redo();
    } else if (history.canRedo()) {
      void history.redo();
    }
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

<svelte:window onkeydown={handleShortcut} onpagehide={() => void controller?.flushDraft()} />
<svelte:document onvisibilitychange={flushDraftWhenHidden} />

<FileDropTarget onFile={openDroppedFile} />

{#if controller && controller.status !== "ready"}
  <main class="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
    {#if controller.status === "loading"}
      <p class="text-muted-foreground" role="status">{messages.editorStates.loading}</p>
    {:else}
      <h1 class="text-xl font-semibold" data-testid="editor-problem">
        {controller.status === "not_found"
          ? messages.editorStates.notFoundTitle
          : messages.editorStates.failedTitle}
      </h1>
      <p class="max-w-md text-sm text-muted-foreground">
        {controller.status === "not_found"
          ? messages.editorStates.notFoundText
          : controller.loadProblem}
      </p>
      {#if controller.recoveryDraft}
        <p class="max-w-md text-sm" data-testid="recovery-offer">
          {messages.recovery.foundWithoutSave}
        </p>
        <div class="flex gap-2">
          <Button onclick={restoreRecoveredChanges}>{messages.recovery.restore}</Button>
          <Button variant="outline" onclick={() => controller.discardRecoveryDraft()}>
            {messages.recovery.discard}
          </Button>
        </div>
      {/if}
      <a
        href={resolve("/")}
        class="text-sm text-blueprint underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      >
        {messages.editorStates.backToList}
      </a>
    {/if}
  </main>
{:else}
  <div class="flex h-dvh flex-col overflow-hidden">
    <EditorTopBar {diagramName} {savedState} />

    {#if controller?.recoveryDraft}
      <aside
        aria-label={messages.recovery.label}
        class="flex flex-wrap items-center gap-3 border-b bg-warning/10 px-3 py-1.5 text-sm"
        data-testid="recovery-offer"
      >
        <span>
          {messages.recovery.found(describeSavedTime(controller.recoveryDraft.writtenAt, now))}
        </span>
        <Button size="sm" onclick={restoreRecoveredChanges}>{messages.recovery.restore}</Button>
        <Button size="sm" variant="outline" onclick={() => controller.discardRecoveryDraft()}>
          {messages.recovery.discard}
        </Button>
      </aside>
    {/if}

    {#if tabLock && !tabLock.isEditingHere}
      <aside
        aria-label={messages.tabLock.label}
        class="flex flex-wrap items-center gap-3 border-b bg-warning/10 px-3 py-1.5 text-sm"
        data-testid="read-only-banner"
      >
        <span>{messages.tabLock.message}</span>
        <Button size="sm" onclick={editHere}>{messages.tabLock.editHere}</Button>
      </aside>
    {/if}

    {#if session}
      <aside
        aria-label={messages.editorStates.previewNoticeLabel}
        class="border-b border-dashed border-blueprint/40 bg-blueprint-soft px-3 py-1 text-xs text-blueprint"
        data-testid="canvas-shows-sample"
      >
        {messages.editorStates.canvasShowsSample}
      </aside>
    {/if}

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

    {#if session && controller}
      <EditorStatusBar
        dialect={messages.dialectNames[controller.dialect as Dialect] ?? controller.dialect}
        tableCount={session.counts.tables}
        columnCount={session.counts.columns}
        relationshipCount={session.counts.relationships}
        warningCount={issues.length}
      />
    {:else}
      <EditorStatusBar
        dialect={sampleDiagram.dialect}
        tableCount={diagram.tables.length}
        {columnCount}
        relationshipCount={diagram.relationships.length}
        warningCount={issues.length}
      />
    {/if}

    <ExportDialog {diagramName} />

    {#if controller}
      <DiagramSettingsDialog
        {controller}
        isOpen={isSettingsOpen}
        onClose={() => (isSettingsOpen = false)}
      />
      <LeaveWithoutSavingDialog
        isOpen={pendingLeaveUrl !== null}
        {diagramName}
        canSave={diagramCommands.canSave()}
        onStay={() => (pendingLeaveUrl = null)}
        onLeave={leave}
        onSaveAndLeave={saveAndLeave}
      />
    {/if}

    <p class="sr-only" aria-live="polite">{diagram.announcement}</p>
  </div>
{/if}
