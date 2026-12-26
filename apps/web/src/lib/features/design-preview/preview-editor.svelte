<script lang="ts">
  // The sample diagram's editor: the design preview on its in-memory sample (PreviewDiagram),
  // never saved and with no core. It keeps the preview's canvas, panels and history until
  // relationships, groups and notes have their real slices (owner, 2026-11-30); real diagrams
  // open in DiagramEditor (features/shell/diagram-editor.svelte).
  import { onDestroy, onMount, tick, untrack, type Snippet } from "svelte";

  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { goto, replaceState } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { docsUrl, isServerMode } from "#lib/app-info.ts";
  import {
    CommandRegistry,
    provideCommandRegistry,
    type EditorCommand,
  } from "#lib/commands/command-registry.ts";
  import { createCodeViewCommands } from "#lib/commands/code-view-commands.ts";
  import { withSchemaPause } from "#lib/commands/schema-pause.ts";
  import {
    formatCodeShortcut,
    isInMenuOrDialog,
    isTyping,
    isUsedByCodeEditor,
    matchesShortcut,
  } from "#lib/commands/shortcuts.ts";
  import CodePane from "#lib/features/code-mode/code-pane.svelte";
  import { CodeActions, createCodeCommands } from "#lib/features/code-mode/code-actions.ts";
  import { CodeJump } from "#lib/features/code-mode/code-jump.svelte.ts";
  import { CodePaneState } from "#lib/features/code-mode/code-pane-state.svelte.ts";
  import { withCanvasShown } from "#lib/features/code-mode/show-canvas-beside-code.ts";
  import CodeSplit from "#lib/features/code-mode/code-split.svelte";
  import type { DiagramSwitch } from "#lib/features/diagrams/diagram-switch.ts";
  import { sampleDiagrams } from "#lib/features/diagrams/sample-diagrams.ts";
  import { createDiagramCommands } from "#lib/features/diagrams/create-diagram-commands.ts";
  import {
    dismissFileChangedNotice,
    showFileChangedNotice,
    type FileChangedNotice,
  } from "#lib/features/diagrams/file-changed-notice.ts";
  import FileChangedDialog from "#lib/features/diagrams/file-changed-dialog.svelte";
  import FileDropTarget from "#lib/features/diagrams/file-drop-target.svelte";
  import FirstVisitDialog from "#lib/features/diagrams/first-visit-dialog.svelte";
  import MakeCopyDialog, {
    type MakeCopyChoice,
  } from "#lib/features/diagrams/make-copy-dialog.svelte";
  import OpenWithUnsavedChangesDialog from "#lib/features/diagrams/open-with-unsaved-changes-dialog.svelte";
  import { useOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import PreferencesDialog from "#lib/features/diagrams/preferences-dialog.svelte";
  import SaveAsDialog from "#lib/features/diagrams/save-as-dialog.svelte";
  import SavedDiagramsDialog, {
    type SavedDiagramChoice,
  } from "#lib/features/diagrams/saved-diagrams-dialog.svelte";
  import ReplaceFileDialog from "#lib/features/diagrams/replace-file-dialog.svelte";
  import {
    describeSaveStatus,
    linkedFilePath,
    type SavePlace,
  } from "#lib/features/diagrams/save-places.ts";
  import { currentTimeIso } from "#lib/features/diagrams/saved-time.ts";
  import {
    SavingPreferences,
    type NewDiagramPlace,
  } from "#lib/features/diagrams/saving-preferences.svelte.ts";
  import { ViewPreferences } from "#lib/features/diagrams/view-preferences.svelte.ts";
  import { startShortSession } from "#lib/features/diagrams/start-short-session.ts";
  import IssuesPanel from "#lib/features/issues/issues-panel.svelte";
  import { useEditorHost } from "#lib/features/shell/editor-host.svelte.ts";
  import EditorStatusBar from "#lib/features/shell/editor-status-bar.svelte";
  import EditorTopBar from "#lib/features/shell/editor-top-bar.svelte";
  import LeftPanel from "#lib/features/shell/left-panel.svelte";
  import RightPanel from "#lib/features/shell/right-panel.svelte";
  import { followShowOnCanvas } from "#lib/features/shell/show-on-canvas.svelte.ts";
  import {
    loadManageAccessDialog,
    loadShareControls,
    loadSnapshotShare,
  } from "#lib/features/sharing/load-share-controls.ts";
  import {
    loadHistoryPanel,
    loadVersionDialogs,
  } from "#lib/features/version-history/load-history-panel.ts";
  import { loadCompareMode } from "#lib/features/version-history/compare/load-compare-mode.ts";
  import {
    compareSearchParameter,
    openVersionPage,
  } from "#lib/features/version-history/version-addresses.ts";
  import type { VersionDialog } from "#lib/features/version-history/version-dialog.ts";
  import { focusCanvasRegionFromInside } from "#lib/features/shell/focus-outside-region.ts";
  import { focusNextRegion } from "#lib/features/shell/region-cycle.ts";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { saveToAccountMessages } from "#lib/i18n/save-to-account-messages.ts";
  import { documentBytes } from "#lib/storage/diagram-document.ts";
  import type { VersionInput, VersionSummary } from "#lib/storage/version-storage.ts";
  import type { OpenedFile } from "#lib/storage/file-storage.ts";
  import { useAppStorage, useDiagramPlace } from "#lib/storage/storage-context.ts";

  import PresentationIcon from "@lucide/svelte/icons/presentation";

  import PreviewCanvas from "./canvas/preview-canvas.svelte";
  import { tableContentWidth, tableMinimumWidthFor } from "./canvas/table-geometry.ts";
  import {
    addColumnToSelectedTable,
    addIndexToSelectedTable,
    addNoteAtViewCenter,
    addTableAtViewCenter,
    deleteSelection,
    copySelection,
    cutSelection,
    duplicateSelection,
    groupSelection,
    nudgeSelection,
    pasteClipboard,
    selectAllTables,
  } from "./editor-actions.ts";
  import { showUndoMessage } from "#lib/features/canvas-ui/undo-message.ts";
  import ImportDialog from "#lib/features/canvas-ui/import-dialog/import-dialog.svelte";
  import DocsLinkButton from "#lib/features/canvas-ui/docs-link-button.svelte";
  import SaveToAccountButton from "#lib/features/canvas-ui/save-to-account-button.svelte";
  import { ImportFlow } from "#lib/features/canvas-ui/import-dialog/import-flow.svelte.ts";

  import { createPreviewAccess } from "./preview-access.ts";
  import { provideEditorPreviewState, snapStep } from "./editor-preview-state.svelte.ts";
  import ExportDialog from "#lib/features/canvas-ui/export-dialog/export-dialog.svelte";
  import { previewDocument } from "./preview-code-document.ts";
  import { PreviewCodeSource } from "./preview-code-source.ts";
  import { previewJumpCanvas } from "./preview-jump-canvas.ts";
  import { createPreviewExportSource } from "./preview-export-source.ts";
  import { createPreviewImportSource } from "./preview-import-source.ts";
  import DiagramSettingsDialog from "./diagram-settings-dialog.svelte";
  import ResetPositionsDialog from "./reset-positions-dialog.svelte";
  import CommandPalette from "./command-palette.svelte";
  import AboutDialog from "#lib/features/canvas-ui/about-dialog.svelte";
  import ShortcutsDialog from "./shortcuts-dialog.svelte";
  import InspectorPanel from "./inspector/inspector-panel.svelte";
  import { providePreviewDiagram } from "./preview-diagram.svelte.ts";
  import { documentFromSample } from "./preview-document.ts";
  import { choosePreviewFolder } from "./preview-folder.ts";
  import { PreviewSaving } from "./preview-saving.svelte.ts";
  import { previewPlaygroundLinkMaker } from "./preview-snapshots.ts";
  import { readPreviewSide } from "./preview-comparison.ts";
  import { PreviewVersions } from "./preview-versions.svelte.ts";
  import { dialectNames } from "./preview-dialects.ts";
  import { diagramIssues } from "./preview-issues.ts";
  import DialectSwitch from "./dialect-switch.svelte";
  import TablesPanel from "./tables-panel/tables-panel.svelte";

  let { diagramId, diagramName }: { diagramId: string; diagramName: string } = $props();

  const storage = useAppStorage();
  const place = useDiagramPlace();
  const handOff = useOpenedFileHandOff();
  const diagramCommands = createDiagramCommands({
    controller: null,
    session: null,
    startSession: startShortSession,
    gridStep: () => editor.gridStep,
    diagrams: storage.diagrams,
    files: storage.files,
    handOff,
    // svelte-ignore state_referenced_locally
    diagramId,
    isReadOnly: () => false,
    openSettings: () => openDiagramSettings(),
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    openDiagram: (copyId) => goto(place.diagramPath(copyId)),
    now: currentTimeIso,
    place,
  });

  const editor = provideEditorPreviewState();
  // svelte-ignore state_referenced_locally
  const diagram = providePreviewDiagram(diagramId, diagramName);

  // Behind the docs, which show the diagram as it is here (DC-01.3), and back from them (DC-07.3).
  const host = useEditorHost();
  // svelte-ignore state_referenced_locally
  const docsAddress = place.docsPath(diagramId);
  $effect(() => {
    host.openDiagram = {
      diagramId,
      get documentVersion() {
        return String(diagram.changeCount);
      },
      readDocument: async () => {
        const copy = diagram.copyDiagram();
        return documentFromSample(copy, { ...copy.settings, id: diagramId });
      },
    };
  });
  followShowOnCanvas({
    isReady: () => !host.isBehindDocs,
    show: ({ tableId, columnId }) => {
      if (diagram.table(tableId) === undefined) {
        return;
      }
      void withCanvasShown(editor, () => {
        if (columnId === null) {
          editor.locateTable(tableId);
        } else {
          editor.showColumn(tableId, columnId);
        }
      });
    },
  });

  /** File > Diagram settings (DM-05.1): the preview's own dialog, never the sample's notice. */
  function openDiagramSettings() {
    editor.isDiagramSettingsDialogOpen = true;
  }
  /** File > Import (IM-01): read with a real core, on the preview's current diagram. */
  const exportGroups = $derived(
    diagram.groups.map((group) => ({
      id: group.id,
      name: group.name,
      tableCount: diagram.tables.filter((table) => table.groupId === group.id).length,
    })),
  );
  const importFlow = new ImportFlow(createPreviewImportSource(diagram, startShortSession, editor));
  /** Code and Split (CM-01): the preview's diagram, written as DBML by a real core. */
  const codeSource = new PreviewCodeSource(diagram, startShortSession, editor);
  const codePaneState = new CodePaneState(codeSource, {
    onRewritten: (message) => toast.warning(message),
  });
  onDestroy(() => codeSource.stop());
  /** File > Export (EX-01): the preview writes JSON itself, and DBML is its code (CM-10.1). */
  const exportSource = createPreviewExportSource(diagram, codeSource);
  /** Share where it gives a snapshot link; a DBML link that is too long offers that (CM-11.2). */
  let snapshotShare = $state.raw<{ openDialog: () => Promise<void> } | null>(null);
  const codeActions = new CodeActions(codePaneState.sync, {
    diagramName: () => diagram.settings.name,
    dialect: () => diagram.dialect,
    isEditable: () => !editor.isPresenting,
    appAddress: () => new URL(resolve("/"), location.origin).href,
    saveToFile: () => saving.openSaveAs(),
    snapshotLink: () => snapshotShare?.openDialog ?? null,
  });
  const codeJump = new CodeJump(codePaneState.sync, previewJumpCanvas(editor, diagram));
  codeJump.followCanvas();
  // A change on the preview is sent once it is made; an edit of the code is one too, and the core
  // has that already.
  $effect(() => {
    if (diagram.changeCount > 0) {
      untrack(() => codeSource.followDiagram());
    }
  });
  /** While the code has errors the schema waits (CM-04.7). */
  $effect(() => {
    diagram.schemaPauseReason =
      codePaneState.sync.errorCount > 0 ? codeModeMessages.schemaPaused : null;
  });
  const issues = $derived(diagramIssues(diagram));

  /**
   * States the preview cannot reach on its own, for the owner's review (D3 of the saving plan):
   * `?show=first-visit` asks the first-visit question again, `?show=file-changed` pretends a
   * linked file changed on disk, `?show=newer-file` opens the diagram with its linked file changed
   * since, `?show=opened-file` starts linked to a file opened from the
   * computer, which has no folder (D10), `?show=playground` is a server's playground, with Save to
   * account (PG-03.1) and its snapshot links (PG-07.3), `?show=sharing` is a diagram on a server, with Share (SH-02). Read once, when
   * the preview opens.
   */
  const shownOnOpen = page.url.searchParams.get("show");

  /** Save to account (PG-03.1): on /draw, and where `?show=playground` asks for it. */
  const canSaveToAccount =
    shownOnOpen === "playground" || (isServerMode && place.kind === "browser");
  /** Share (SH-02): where the server keeps the diagrams, and where `?show=sharing` asks for it. */
  const access =
    shownOnOpen === "sharing" || (isServerMode && place.kind === "server")
      ? createPreviewAccess()
      : null;
  /** The sign-in page a signed-out visitor passes; signing in there only pretends. */
  let isSignInStepShown = $state(false);

  function finishSignInStep(isSignedIn: boolean) {
    isSignInStepShown = false;
    if (isSignedIn) {
      toast.success(saveToAccountMessages.saved);
    }
  }

  /** Save, Save as and the save status pretend to save (D3 of the saving plan): nothing is written. */
  const saving = new PreviewSaving({
    canWriteFiles: storage.files.canWriteFiles,
    isFileChangedOnDisk: shownOnOpen === "file-changed" || shownOnOpen === "newer-file",
    chooseFolder: choosePreviewFolder,
    onFileChanged: tellFileChanged,
  });
  if (shownOnOpen === "opened-file" || shownOnOpen === "newer-file") {
    saving.place = "device";
    saving.fileName = "orders.dbts.json";
    saving.folderName = null;
  }
  onMount(() => {
    saving.tellFileChanged("opening");
    return dismissFileChangedNotice;
  });
  /** Where new diagrams are saved and autosave, remembered in this browser (PG-11.4, PG-17.2). */
  const preferences = new SavingPreferences();
  /** Optimized view (CV-25.1), remembered in this browser; the canvas follows it at once. */
  const viewPreferences = new ViewPreferences();
  // File > Autosave and Preferences change the same answer (D6).
  $effect(() => {
    saving.isAutosaveOn = preferences.isAutosaveOn;
  });
  $effect(() => {
    if (diagram.changeCount > 0) {
      untrack(() => saving.noteChange());
    }
  });
  let now = $state(new Date());
  onMount(() => {
    const clock = setInterval(() => (now = new Date()), 30_000);
    return () => clearInterval(clock);
  });
  const savedState = $derived(describeSaveStatus(saving.status, now));

  /** Says where the preview saved, in the real editor's words. */
  function announceSave(place: SavePlace) {
    const fileName = saving.fileName ?? "";
    if (place === "browser") {
      toast(messages.saving.savedInBrowser);
    } else if (place === "device") {
      toast(messages.saving.savedToFile(fileName));
    } else {
      toast(messages.saving.downloaded(fileName));
    }
  }

  async function saveFromPreview() {
    const place = await saving.save();
    if (place !== null) {
      announceSave(place);
    }
  }

  async function saveAsFromPreview(choice: { place: SavePlace; fileName: string }) {
    // A cancelled folder window or the Replace question leaves Save as open, so no toast yet.
    if ((await saving.saveAs(choice)) === "saved") {
      announceSave(choice.place);
    }
  }

  /** Replace in the question (D9): the file name already in the folder is taken over. */
  async function replaceFileFromPreview() {
    await saving.replaceFile();
    announceSave("device");
  }

  /** Overwrite in the changed file question (PG-09.7): the pretend file takes this version. */
  async function overwriteChangedFile() {
    dismissFileChangedNotice();
    await saving.overwriteChangedFile();
    toast(messages.saving.savedToFile(saving.fileName ?? ""));
  }

  /** The notice about the pretend file, with the real editor's words and buttons. */
  function tellFileChanged(notice: FileChangedNotice) {
    showFileChangedNotice(notice, () => {
      if (notice.foundBy === "opening" && !saving.hasUnsavedChanges) {
        openFileVersion();
      } else {
        saving.askAboutChangedFile();
      }
    });
  }

  function openFileVersion() {
    dismissFileChangedNotice();
    saving.openFileVersion();
    toast(messages.fileChanged.opened(saving.fileName ?? ""));
  }

  /** The first-visit question (PG-11.4): shown until a place is chosen or it is turned off. */
  let isFirstVisitOpen = $state(preferences.shouldAskOnFirstVisit || shownOnOpen === "first-visit");

  function answerFirstVisit(answer: { place: NewDiagramPlace; isQuestionOff: boolean }) {
    preferences.answerFirstVisit(answer);
    isFirstVisitOpen = false;
    if (answer.place === "later") {
      // Decide later: the pretend diagram becomes never saved, so Save opens Save as (D5).
      saving.place = null;
      saving.fileName = null;
    }
  }

  let isPreferencesOpen = $state(false);

  /** File > Make a copy (DM-04.1, DM-04.2): a new diagram or a saved one; nothing is written. */
  let isMakeCopyOpen = $state(false);
  let copyTargets = $state<SavedDiagramChoice[]>([]);

  async function openMakeCopy() {
    copyTargets = (await storage.diagrams.list()).map((summary) => ({
      ...summary,
      linkedFileName: null,
    }));
    isMakeCopyOpen = true;
  }

  function makeCopyFromPreview(choice: MakeCopyChoice) {
    isMakeCopyOpen = false;
    if (choice.target === "new") {
      toast(messages.makeCopy.made);
      return;
    }
    const targetName = copyTargets.find((diagram) => diagram.id === choice.diagramId)?.name ?? "";
    toast(messages.makeCopyDialog.addedTo(targetName));
  }

  function unlinkFileFromPreview() {
    const fileName = saving.unlinkFile();
    if (fileName !== null) {
      toast(messages.saving.unlinked(fileName));
    }
  }

  /**
   * Opening another diagram with unsaved changes asks this window or a new window (PG-09.10);
   * without unsaved changes it opens here at once.
   */
  let pendingOpen = $state<{ openHere: () => void; openInNewWindow: () => void } | null>(null);

  function whenSaved(openHere: () => void, openInNewWindow: () => void) {
    if (!saving.hasUnsavedChanges) {
      openHere();
      return;
    }
    pendingOpen = { openHere, openInNewWindow };
  }

  async function saveAndOpen() {
    const open = pendingOpen;
    pendingOpen = null;
    await saveFromPreview();
    open?.openHere();
  }

  function discardAndOpen() {
    const open = pendingOpen;
    pendingOpen = null;
    open?.openHere();
  }

  function openInNewWindow() {
    const open = pendingOpen;
    pendingOpen = null;
    open?.openInNewWindow();
  }

  /** File > Open > This device... (Mod+O): the file picker; a new window comes with part 10. */
  function openFromDevice() {
    whenSaved(
      () => void diagramCommands.open(),
      () => toast(messages.openChoice.newWindowLater),
    );
  }

  /** File > Open > Browser... (D7): the diagrams saved in this browser. */
  let isSavedDiagramsDialogOpen = $state(false);
  let savedDiagrams = $state<SavedDiagramChoice[]>([]);

  async function openFromBrowser() {
    savedDiagrams = (await storage.diagrams.list()).map((summary) => ({
      ...summary,
      linkedFileName: null,
    }));
    isSavedDiagramsDialogOpen = true;
  }

  function openSavedDiagram(savedDiagramId: string) {
    isSavedDiagramsDialogOpen = false;
    const diagramPath = place.diagramPath(savedDiagramId);
    whenSaved(
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
      () => void goto(diagramPath),
      () => window.open(diagramPath, "_blank"),
    );
  }

  /** File > Switch diagram and the palette's Diagrams (NV-08), on the samples. */
  const diagramSwitch: DiagramSwitch = {
    readOthers: async () =>
      sampleDiagrams
        .filter((sample) => sample.id !== diagramId)
        .map(({ id, name, dialect }) => ({ id, name, detail: dialect })),
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    open: (sampleId) => void goto(place.diagramPath(sampleId)),
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    openList: () => void goto(place.listPath),
  };

  /** Version history (VH-01, VH-02, VH-04) on versions kept in memory. */
  const versions = new PreviewVersions(diagram);
  /** The dialogs are loaded when one is first opened, and then stay on the page. */
  let areVersionDialogsNeeded = $state(false);

  function openVersionDialog(dialog: VersionDialog) {
    areVersionDialogsNeeded = true;
    versions.openDialog = dialog;
  }

  async function tagVersion(input: VersionInput): Promise<null> {
    versions.tag(input);
    versions.openDialog = null;
    toast(editorMessages.versionHistory.tagged(input.name));
    return null;
  }

  async function restoreVersion(
    version: VersionSummary,
    isCurrentTaggedFirst: boolean,
  ): Promise<null> {
    // The selected objects may not be in the version.
    editor.select(null);
    versions.restore(version, isCurrentTaggedFirst);
    versions.openDialog = null;
    toast(editorMessages.versionHistory.restored(version.name));
    return null;
  }

  async function deleteVersion(version: VersionSummary): Promise<null> {
    versions.remove(version);
    versions.openDialog = null;
    toast(editorMessages.versionHistory.deleted(version.name));
    return null;
  }

  /**
   * The version compare mode shows (VH-05), over the editor, which stays as it was behind it. It
   * always draws the online shop pair, any version as the older shop. A version's page asks for it with `?compare=`.
   */
  let comparedVersion = $state.raw<VersionSummary | null>(
    versions.versions.find(
      (version) => version.id === page.url.searchParams.get(compareSearchParameter),
    ) ?? null,
  );

  async function exitCompare(): Promise<void> {
    const versionId = comparedVersion?.id;
    comparedVersion = null;
    if (page.url.searchParams.has(compareSearchParameter)) {
      const address = new URL(page.url.href);
      address.searchParams.delete(compareSearchParameter);
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
      replaceState(address, page.state);
    }
    await tick();
    document.getElementById(`version-row-${versionId}`)?.focus();
  }

  // Undo feedback (feature 21): a toast says what undo or redo changed, with the opposite action.
  $effect(() => {
    const event = diagram.historyEvent;
    if (!event) {
      return;
    }
    untrack(() =>
      showUndoMessage(event.kind, event.label, () =>
        event.kind === "undo" ? diagram.redo() : diagram.undo(),
      ),
    );
  });
  const columnCount = $derived(
    diagram.tables.reduce((total, table) => total + table.columns.length, 0),
  );
  const hasSelection = $derived(editor.hasAnySelection);
  /** Tables, a group or a note can be copied (feature 16). */
  const canCopy = $derived(
    editor.selectedTableIds.length > 0 ||
      editor.selection?.kind === "group" ||
      editor.selection?.kind === "note",
  );
  const hasTableSelected = $derived(editor.selectedTableId !== null);
  const labels = messages.menus;

  // The menu bar reads these; the preview's own shortcuts stay in handleShortcut below.
  const commands = provideCommandRegistry(new CommandRegistry());
  const previewCommands: EditorCommand[] = [
    { id: "file.new", label: labels.newDiagram, shortcut: "Mod+Alt+N" },
    {
      id: "file.linkedFile",
      get label() {
        return labels.linkedFile(saving.linkedFile ? linkedFilePath(saving.linkedFile) : "");
      },
      isAvailable: () => saving.isLinked,
    },
    {
      id: "file.open",
      label: labels.openFromDevice,
      shortcut: "Mod+O",
      run: openFromDevice,
    },
    {
      id: "file.openFromBrowser",
      label: labels.openFromBrowser,
      run: () => void openFromBrowser(),
    },
    { id: "file.import", label: labels.import, shortcut: "Mod+I", run: () => editor.openImport() },
    { id: "file.export", label: labels.export, run: () => editor.openExport() },
    {
      id: "file.save",
      label: labels.save,
      shortcut: "Mod+S",
      run: () => void saveFromPreview(),
    },
    {
      id: "file.saveAs",
      label: labels.saveAs,
      shortcut: "Mod+Shift+S",
      run: () => saving.openSaveAs(),
    },
    ...(canSaveToAccount
      ? [
          {
            id: "file.saveToAccount",
            label: editorMessages.saveToAccount.save,
            run: () => (isSignInStepShown = true),
          } satisfies EditorCommand,
        ]
      : []),
    {
      id: "file.autosave",
      label: labels.autosave,
      isChecked: () => preferences.isAutosaveOn,
      run: () => preferences.update({ isAutosaveOn: !preferences.isAutosaveOn }),
    },
    {
      id: "file.unlinkFile",
      label: labels.unlinkFile,
      isAvailable: () => saving.isLinked,
      run: unlinkFileFromPreview,
    },
    {
      id: "file.makeCopy",
      label: labels.makeCopy,
      isAvailable: () => true,
      run: () => void openMakeCopy(),
    },
    {
      id: "file.tagVersion",
      label: editorMessages.versionHistory.tagVersion,
      run: () => openVersionDialog({ kind: "tag" }),
    },
    {
      // Opens the right panel at History (NV-04.2).
      id: "file.versionHistory",
      label: labels.versionHistory,
      run: () => editor.showRightPanelTab("history"),
    },
    {
      id: "file.settings",
      label: labels.diagramSettings,
      shortcut: "Mod+,",
      run: () => openDiagramSettings(),
    },
    {
      id: "file.preferences",
      label: labels.preferences,
      run: () => (isPreferencesOpen = true),
    },
    {
      id: "edit.undo",
      label: labels.undo,
      shortcut: "Mod+Z",
      isAvailable: () => diagram.canUndo,
      run: () => diagram.undo(),
    },
    {
      id: "edit.redo",
      label: labels.redo,
      shortcut: "Mod+Shift+Z",
      isAvailable: () => diagram.canRedo,
      run: () => diagram.redo(),
    },
    {
      id: "edit.addTable",
      label: labels.addTable,
      shortcut: "T",
      run: () => addTableAtViewCenter(editor, diagram),
    },
    {
      id: "edit.addColumn",
      label: labels.addColumn,
      shortcut: "Mod+Enter",
      isAvailable: () => hasTableSelected,
      run: () => addColumnToSelectedTable(editor, diagram),
    },
    {
      id: "edit.addIndex",
      label: labels.addIndex,
      shortcut: "Mod+'",
      isAvailable: () => hasTableSelected,
      run: () => addIndexToSelectedTable(editor, diagram),
    },
    {
      id: "edit.addNote",
      label: labels.addNote,
      shortcut: "N",
      run: () => addNoteAtViewCenter(editor, diagram),
    },
    {
      id: "edit.group",
      label: labels.group,
      shortcut: "Mod+G",
      isAvailable: () => editor.selectedTableIds.length > 0,
      run: () => groupSelection(editor, diagram),
    },
    {
      id: "edit.cut",
      label: labels.cut,
      shortcut: "Mod+X",
      isAvailable: () => canCopy,
      run: () => cutSelection(editor, diagram),
    },
    {
      id: "edit.copy",
      label: labels.copy,
      shortcut: "Mod+C",
      isAvailable: () => canCopy,
      run: () => void copySelection(editor, diagram),
    },
    {
      id: "edit.paste",
      label: labels.paste,
      shortcut: "Mod+V",
      isAvailable: () => editor.clipboard !== null,
      run: () => pasteClipboard(editor, diagram),
    },
    {
      id: "edit.duplicate",
      label: labels.duplicate,
      shortcut: "Mod+D",
      isAvailable: () => canCopy,
      run: () => duplicateSelection(editor, diagram),
    },
    {
      id: "edit.search",
      label: labels.search,
      shortcut: "Mod+F",
      run: () => editor.focusTableSearch(),
    },
    {
      id: "edit.delete",
      label: labels.delete,
      shortcut: "Delete",
      isAvailable: () => hasSelection,
      run: () => deleteSelection(editor, diagram),
    },
    ...createCodeCommands(codeActions),
    ...createCodeViewCommands(editor),
    {
      id: "view.docs",
      label: editorMessages.docs.open,
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
      run: () => void goto(docsAddress),
    },
    { id: "view.zoomIn", label: messages.zoomIn, shortcut: "=", run: () => editor.zoomIn() },
    { id: "view.zoomOut", label: messages.zoomOut, shortcut: "-", run: () => editor.zoomOut() },
    {
      id: "view.resetZoom",
      label: messages.resetZoom,
      shortcut: "Mod+0",
      run: () => editor.resetZoom(),
    },
    {
      id: "view.fitToView",
      label: messages.fitToView,
      shortcut: "Shift+1",
      run: () => editor.fitToView(),
    },
    {
      id: "view.snapToGrid",
      get label() {
        return editor.isSnapToGridOn ? labels.turnSnapOff : labels.turnSnapOn;
      },
      run: () => editor.toggleSnapToGrid(),
    },
    {
      // The grid (CV-02.3): blueprint lines, or dots; remembered in this browser.
      id: "view.gridStyle",
      get label() {
        return editor.gridStyle === "lines" ? labels.useDotGrid : labels.useLineGrid;
      },
      run: () => editor.setGridStyle(editor.gridStyle === "lines" ? "dots" : "lines"),
    },
    {
      id: "view.comments",
      get label() {
        return editor.areCommentsShown ? labels.hideComments : labels.showComments;
      },
      run: () => editor.toggleComments(),
    },
    {
      id: "view.minimap",
      get label() {
        return editor.isMinimapOpen ? labels.hideMinimap : labels.showMinimap;
      },
      shortcut: "Alt+M",
      run: () => editor.toggleMinimap(),
    },
    {
      id: "view.fullscreen",
      label: labels.fullscreen,
      shortcut: "F11",
      run: () => void document.documentElement.requestFullscreen?.(),
    },
    {
      id: "view.leftPanel",
      label: messages.toggleLeftPanel,
      shortcut: "Mod+Shift+\\",
      run: () => editor.toggleLeftPanel(),
    },
    {
      id: "view.rightPanel",
      label: messages.toggleRightPanel,
      run: () => editor.setRightPanelOpen(!editor.isRightPanelOpen),
    },
    {
      id: "help.keyboardShortcuts",
      label: labels.keyboardShortcuts,
      shortcut: "Mod+/",
      run: () => (editor.isShortcutsDialogOpen = true),
    },
    {
      id: "help.docs",
      label: labels.docs,
      run: () => window.open(docsUrl, "_blank", "noopener"),
    },
    { id: "help.about", label: labels.about, run: () => (editor.isAboutDialogOpen = true) },
  ];
  commands.register(...withSchemaPause(previewCommands, () => diagram.schemaPauseReason));

  /** A file dropped on the open editor goes to the import dialog, read at once (IM-01.2, D15). */
  function importDroppedFile(file: OpenedFile | null) {
    if (!file || editor.isPresenting) {
      return;
    }
    editor.openImport();
    void importFlow.readFileBytes(file.name, file.bytes);
  }

  // Editor shortcuts (02-feature-inventory.md section 11). Canvas keys do nothing while typing
  // or in a menu (NV-09); the panel toggle, search, export, add column and add index work everywhere.
  /**
   * Shift+1 by the key's place, as the real canvas matches it: the character it types depends on
   * the keyboard layout (`!` on US keyboards, `1` on some others and in automated browsers).
   */
  function isFitToViewKey(event: KeyboardEvent): boolean {
    return event.shiftKey && event.code === "Digit1";
  }

  /**
   * While presenting the diagram is read-only: Escape stops, Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo
   * and redo drawings, and the zoom keys still zoom.
   */
  function handlePresentationShortcut(event: KeyboardEvent) {
    const hasModifier = event.metaKey || event.ctrlKey;
    if (event.key === "Escape") {
      event.preventDefault();
      editor.stopPresenting();
    } else if (hasModifier && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) {
        editor.presentation.redo();
      } else {
        editor.presentation.undo();
      }
    } else if (!hasModifier && (event.key === "=" || event.key === "+")) {
      editor.zoomIn();
    } else if (!hasModifier && event.key === "-") {
      editor.zoomOut();
    } else if (!hasModifier && isFitToViewKey(event)) {
      editor.fitToView();
    } else if (hasModifier && !["c", "f"].includes(event.key.toLowerCase())) {
      // Other editor shortcuts (save, open, add column, ...) do nothing while presenting.
      event.preventDefault();
    }
  }

  function handleShortcut(event: KeyboardEvent) {
    // Compare mode and the docs have their own keys, and nothing behind them changes (VH-05.4).
    if (
      comparedVersion !== null ||
      isSignInStepShown ||
      host.isBehindDocs ||
      isUsedByCodeEditor(event)
    ) {
      return;
    }
    if (editor.isPresenting) {
      handlePresentationShortcut(event);
      return;
    }
    const hasModifier = event.metaKey || event.ctrlKey;
    const isTypingNow = isTyping(event.target);
    if (isInMenuOrDialog(event.target)) {
      return;
    }
    // F6 and Shift+F6 move between the regions (TH-04.5), from text fields too.
    if (event.key === "F6" && !hasModifier && !event.altKey) {
      event.preventDefault();
      focusNextRegion(event.shiftKey ? -1 : 1);
      return;
    }
    if (matchesShortcut(event, formatCodeShortcut)) {
      commands.runShortcut(event);
      return;
    }
    // Open, Save and Save as work while typing too.
    if (hasModifier && !event.altKey && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (event.shiftKey) {
        saving.openSaveAs();
      } else {
        void saveFromPreview();
      }
      return;
    }
    if (hasModifier && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "o") {
      event.preventDefault();
      openFromDevice();
      return;
    }
    if (hasModifier && !event.shiftKey && !event.altKey && event.key === ",") {
      event.preventDefault();
      openDiagramSettings();
      return;
    }
    if (hasModifier && event.shiftKey && event.code === "Backslash") {
      event.preventDefault();
      editor.toggleLeftPanel();
      return;
    }
    if (hasModifier && !event.shiftKey && event.key.toLowerCase() === "k") {
      event.preventDefault();
      editor.isCommandPaletteOpen = true;
      return;
    }
    if (hasModifier && event.key === "/") {
      event.preventDefault();
      editor.isShortcutsDialogOpen = true;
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
    if (hasModifier && !event.shiftKey && event.key.toLowerCase() === "i") {
      event.preventDefault();
      editor.openImport();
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
    if (hasModifier && !event.shiftKey && !event.altKey) {
      const clipboardKeys: Record<string, () => void> = {
        c: () => void copySelection(editor, diagram),
        x: () => cutSelection(editor, diagram),
        v: () => pasteClipboard(editor, diagram),
        d: () => duplicateSelection(editor, diagram),
      };
      const runClipboardKey = clipboardKeys[event.key.toLowerCase()];
      if (runClipboardKey) {
        event.preventDefault();
        runClipboardKey();
        return;
      }
    }
    if (hasModifier && !event.shiftKey && event.key.toLowerCase() === "a") {
      event.preventDefault();
      selectAllTables(editor, diagram);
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
    if (event.altKey && !hasModifier && isWidthKey(event)) {
      changeSelectedTableWidth(event);
      return;
    }
    if (hasModifier || event.altKey) {
      return;
    }
    const arrowSteps: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (isFitToViewKey(event)) {
      event.preventDefault();
      editor.fitToView();
      return;
    }
    if (event.shiftKey && event.code === "Digit2") {
      event.preventDefault();
      editor.zoomToSelection();
      return;
    }
    const arrowStep = arrowSteps[event.key];
    if (arrowStep) {
      const distance = snapStep * (event.shiftKey ? 4 : 1);
      if (nudgeSelection(editor, diagram, arrowStep[0] * distance, arrowStep[1] * distance)) {
        event.preventDefault();
      }
      return;
    }
    runCanvasKey(event);
  }

  function isWidthKey(event: KeyboardEvent): boolean {
    return event.key === "ArrowLeft" || event.key === "ArrowRight";
  }

  /**
   * Alt+ArrowLeft and Alt+ArrowRight narrow and widen the selected table a grid step,
   * Alt+Shift+ArrowRight fits it to its content (TH-04.1, D8), on the canvas or the page only.
   */
  function changeSelectedTableWidth(event: KeyboardEvent) {
    const target = event.target;
    const isOnCanvas =
      !(target instanceof HTMLElement) ||
      target === document.body ||
      target.closest("[data-editor-region=canvas]") !== null;
    const table = editor.selectedTableId ? diagram.table(editor.selectedTableId) : undefined;
    if (!isOnCanvas || !table) {
      return;
    }
    event.preventDefault();
    if (event.shiftKey) {
      if (event.key === "ArrowRight") {
        diagram.fitTableWidth(
          table.id,
          tableContentWidth(table, diagram.dialect === "mysql", diagram.schemaNameOf(table)),
        );
      }
      return;
    }
    const deltaWidth = event.key === "ArrowRight" ? snapStep : -snapStep;
    diagram.stepTableWidth(table.id, deltaWidth, tableMinimumWidthFor(table));
  }

  function runCanvasKey(event: KeyboardEvent) {
    const canvasKeys: Record<string, () => void> = {
      "=": () => editor.zoomIn(),
      "+": () => editor.zoomIn(),
      "-": () => editor.zoomOut(),
      t: () => addTableAtViewCenter(editor, diagram),
      n: () => addNoteAtViewCenter(editor, diagram),
      v: () => (editor.tool = "select"),
      h: () => (editor.tool = "pan"),
      f: () => (editor.isFocusModeOn = !editor.isFocusModeOn),
      Delete: () => deleteSelection(editor, diagram),
      Backspace: () => deleteSelection(editor, diagram),
      Escape: () => {
        if (editor.selection?.kind === "relationship") {
          editor.closeRelationship();
        } else {
          editor.select(null);
        }
        // From inside the canvas, Escape also focuses the canvas region (TH-04.5).
        focusCanvasRegionFromInside();
      },
      F2: () => {
        if (editor.selection?.kind === "group") {
          editor.groupToRename = editor.selection.id;
          return;
        }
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
  {#if !host.isBehindDocs}
    <title>{diagram.settings.name} | {messages.appName}</title>
  {/if}
</svelte:head>

<svelte:window onkeydown={handleShortcut} />

<FileDropTarget
  onFile={importDroppedFile}
  dropMessage={editorMessages.importDialog.dropToImport}
  isIgnored={comparedVersion !== null || host.isBehindDocs}
/>

{#if comparedVersion}
  {#await loadCompareMode() then { default: CompareMode }}
    <CompareMode
      class="fixed inset-0 z-50"
      versions={versions.versions}
      startSides={{
        base: { kind: "version", versionId: comparedVersion.id },
        other: { kind: "current" },
      }}
      readSide={readPreviewSide}
      onExit={() => void exitCompare()}
    />
  {/await}
{/if}

{#if isSignInStepShown}
  {#await import("./preview-sign-in-step.svelte") then { default: PreviewSignInStep }}
    <PreviewSignInStep
      onSignIn={() => finishSignInStep(true)}
      onBack={() => finishSignInStep(false)}
    />
  {/await}
{/if}

<div
  class="flex h-dvh flex-col overflow-hidden {comparedVersion || isSignInStepShown
    ? 'invisible'
    : ''}"
  inert={comparedVersion !== null || isSignInStepShown}
>
  {#if !editor.isPresenting}
    <EditorTopBar
      diagramName={diagram.settings.name}
      {savedState}
      linkedFile={saving.linkedFile}
      onSaveStatusClick={() => void saveFromPreview()}
      {diagramSwitch}
    >
      {#snippet afterName()}
        {#if access && loadShareControls}
          {#await loadShareControls() then { PublicBadge }}<PublicBadge {access} />{/await}
        {/if}
      {/snippet}
      {#snippet afterViewSwitch()}
        <DocsLinkButton {docsAddress} />
        {#if canSaveToAccount}
          <SaveToAccountButton onclick={() => (isSignInStepShown = true)} />
        {/if}
        <button
          type="button"
          class="mr-1 hidden items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none md:flex"
          title={editorMessages.presentation.presentHint}
          onclick={() => editor.startPresenting()}
        >
          <PresentationIcon aria-hidden="true" class="size-3.5" />{editorMessages.presentation
            .present}
        </button>
        {#if access && loadShareControls}
          {#await loadShareControls() then { ShareMenu }}<ShareMenu
              {access}
              diagramName={diagram.settings.name}
              embedPreviewAddress={resolve("/design-preview/shared-view/[[state]]", {
                state: "embed",
              })}
            />{/await}
        {/if}
        {#if access === null}
          {#await loadSnapshotShare() then SnapshotShare}<SnapshotShare
              bind:this={snapshotShare}
              readDocument={async () => documentBytes(previewDocument(diagram))}
              saveToFile={() => saving.openSaveAs()}
              loadLinkMaker={canSaveToAccount ? async () => previewPlaygroundLinkMaker : undefined}
            />{/await}
        {/if}
      {/snippet}
    </EditorTopBar>
  {/if}

  <div class="relative flex min-h-0 flex-1">
    {#if editor.isLeftPanelOpen && !editor.isPresenting}
      <LeftPanel>
        {#snippet tablesTab()}
          <TablesPanel />
        {/snippet}
        {#snippet inspectorTab()}
          <InspectorPanel />
        {/snippet}
      </LeftPanel>
    {/if}

    <main class="flex min-w-0 flex-1">
      <CodeSplit layout={editor} editorSide={viewPreferences.codeEditorSide}>
        {#snippet codePane(divider: Snippet)}
          <CodePane
            {divider}
            editorSide={viewPreferences.codeEditorSide}
            code={codePaneState}
            jump={codeJump}
            actions={codeActions}
            documentVersion={1}
            isReadOnly={false}
            isResting={host.isBehindDocs}
            onCollapse={() => editor.setView("canvas")}
          />
        {/snippet}
        {#snippet canvas()}
          <PreviewCanvas
            isOptimizedViewOn={viewPreferences.isOptimizedViewOn}
            onShowInCode={(tableId) => codeJump.showInCode(tableId)}
          />
        {/snippet}
      </CodeSplit>
    </main>

    {#if editor.isRightPanelOpen && !editor.isPresenting}
      <RightPanel issueCount={issues.length}>
        {#snippet issuesTab()}
          <IssuesPanel {issues} onLocateTable={(tableId) => editor.locateTable(tableId)} />
        {/snippet}
        {#snippet historyTab()}
          {#await loadHistoryPanel() then { default: HistoryPanel }}
            <HistoryPanel
              versions={versions.versions}
              onTag={() => openVersionDialog({ kind: "tag" })}
              onOpenPreview={(version) => openVersionPage(place.versionPath(diagramId, version.id))}
              onRestore={(version) => openVersionDialog({ kind: "restore", version })}
              onCompare={(version) => (comparedVersion = version)}
              onDelete={(version) => openVersionDialog({ kind: "delete", version })}
            />
          {/await}
        {/snippet}
      </RightPanel>
    {/if}
  </div>

  {#if !editor.isPresenting}
    <EditorStatusBar
      dialect={dialectNames[diagram.dialect]}
      tableCount={diagram.tables.length}
      {columnCount}
      relationshipCount={diagram.relationships.length}
      warningCount={issues.length}
      isDesignPreview
    >
      {#snippet dialectControl()}
        <DialectSwitch />
      {/snippet}
    </EditorStatusBar>
  {/if}

  <ExportDialog
    source={exportSource}
    diagramName={diagram.settings.name}
    tableTotal={diagram.tables.length}
    groups={exportGroups}
    selectedTableIds={editor.selectedTableIds}
    formatId={editor.exportFormat}
    onChooseFormat={(formatId) => editor.chooseExportFormat(formatId)}
    isOpen={editor.isExportDialogOpen}
    onOpenChange={(isOpen) => {
      if (!isOpen) {
        editor.closeExport();
      }
    }}
  />
  <ImportDialog
    flow={importFlow}
    diagramDialect={diagram.dialect}
    isOpen={editor.isImportDialogOpen}
    onOpenChange={(isOpen) => {
      if (!isOpen) {
        void importFlow.close();
        editor.closeImport();
      }
    }}
  />
  <SaveAsDialog
    isOpen={saving.isSaveAsOpen}
    onOpenChange={(isOpen) => (saving.isSaveAsOpen = isOpen)}
    diagramName={diagram.settings.name}
    places={saving.places}
    lastPlace={saving.lastPlace}
    onSave={(choice) => void saveAsFromPreview(choice)}
  />
  <SavedDiagramsDialog
    isOpen={isSavedDiagramsDialogOpen}
    onOpenChange={(isOpen) => (isSavedDiagramsDialogOpen = isOpen)}
    diagrams={savedDiagrams}
    {now}
    currentDiagramId={diagramId}
    onOpen={openSavedDiagram}
  />
  <OpenWithUnsavedChangesDialog
    isOpen={pendingOpen !== null}
    diagramName={diagram.settings.name}
    canSave={saving.place !== null}
    onCancel={() => (pendingOpen = null)}
    onOpenInNewWindow={openInNewWindow}
    onDiscardAndOpen={discardAndOpen}
    onSaveAndOpen={() => void saveAndOpen()}
  />
  <FirstVisitDialog
    isOpen={isFirstVisitOpen && comparedVersion === null && !host.isBehindDocs}
    canWriteFiles={storage.files.canWriteFiles}
    onAnswer={answerFirstVisit}
  />
  <PreferencesDialog
    isOpen={isPreferencesOpen}
    onOpenChange={(isOpen) => (isPreferencesOpen = isOpen)}
    {preferences}
    canWriteFiles={storage.files.canWriteFiles}
    {viewPreferences}
  />
  <FileChangedDialog
    isOpen={saving.isFileChangedOpen}
    fileName={saving.fileName ?? ""}
    onOverwrite={() => void overwriteChangedFile()}
    onOpenFileVersion={openFileVersion}
    onCancel={() => saving.cancelFileChanged()}
  />
  <ReplaceFileDialog
    isOpen={saving.replaceQuestion !== null}
    fileName={saving.replaceQuestion?.fileName ?? ""}
    folderName={saving.replaceQuestion?.folderName ?? ""}
    onReplace={() => void replaceFileFromPreview()}
    onCancel={() => saving.cancelReplace()}
  />
  <MakeCopyDialog
    isOpen={isMakeCopyOpen}
    onOpenChange={(isOpen) => (isMakeCopyOpen = isOpen)}
    diagramName={diagram.settings.name}
    diagrams={copyTargets}
    currentDiagramId={diagramId}
    onMakeCopy={makeCopyFromPreview}
  />
  {#if areVersionDialogsNeeded}
    {#await loadVersionDialogs() then { default: VersionDialogs }}
      <VersionDialogs
        openDialog={versions.openDialog}
        onClose={() => (versions.openDialog = null)}
        onTag={tagVersion}
        onRestore={restoreVersion}
        onDelete={deleteVersion}
      />
    {/await}
  {/if}
  <ResetPositionsDialog />
  <DiagramSettingsDialog {access} />
  {#if access?.hasOpenedDialog && loadManageAccessDialog}
    {#await loadManageAccessDialog() then { default: ManageAccessDialog }}
      <ManageAccessDialog {access} />
    {/await}
  {/if}
  <ShortcutsDialog />
  <AboutDialog
    isOpen={editor.isAboutDialogOpen}
    onOpenChange={(isOpen) => (editor.isAboutDialogOpen = isOpen)}
  />
  <CommandPalette commands={previewCommands} {diagramSwitch} />

  <p class="sr-only" aria-live="polite">{diagram.announcement}</p>
</div>
