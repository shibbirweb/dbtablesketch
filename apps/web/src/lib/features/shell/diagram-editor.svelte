<script lang="ts">
  // The editor for a real diagram (11-ui-architecture.md, Editor layout): top bar with the menus,
  // the left panel (Tables and Inspector), the canvas, the right panel (Issues and History) and
  // the status bar. The diagram lives in the core (CoreSession); the light index, the render cache, table details
  // and the selection follow its events, and every edit is a `session.apply` (D14). Its storage
  // controller opens and saves it (PG-08, PG-09); one tab edits a diagram at a time (PG-08.6),
  // and leaving with unsaved changes asks first (PG-08.4, PG-08.7).
  import type { Diagram, Dialect } from "@dbtablesketch/core-protocol";
  import PresentationIcon from "@lucide/svelte/icons/presentation";
  import { onDestroy, onMount, tick, untrack, type Snippet } from "svelte";

  import { beforeNavigate, goto, replaceState } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { appVersion, isServerMode } from "#lib/app-info.ts";
  import { applyEdit } from "#lib/commands/apply-edit.ts";
  import {
    ClipboardActions,
    provideClipboardActions,
  } from "#lib/commands/clipboard-actions.svelte.ts";
  import { ColumnActions, provideColumnActions } from "#lib/commands/column-actions.svelte.ts";
  import {
    NoteAndGroupActions,
    provideNoteAndGroupActions,
  } from "#lib/commands/note-and-group-actions.ts";
  import {
    CommandRegistry,
    provideCommandRegistry,
    type CommandId,
  } from "#lib/commands/command-registry.ts";
  import { DialectActions } from "#lib/commands/dialect-actions.svelte.ts";
  import { createEditorCommands } from "#lib/commands/editor-commands.ts";
  import {
    isInMenuOrDialog,
    isTyping,
    isUsedByCodeEditor,
    matchesShortcut,
  } from "#lib/commands/shortcuts.ts";
  import { IndexActions, provideIndexActions } from "#lib/commands/index-actions.svelte.ts";
  import {
    RelationshipActions,
    provideRelationshipActions,
  } from "#lib/commands/relationship-actions.svelte.ts";
  import { TableActions, provideTableActions } from "#lib/commands/table-actions.svelte.ts";
  import { newObjectId, startCoreWorker } from "#lib/core";
  import { CanvasState, provideCanvasState } from "#lib/features/canvas/canvas-state.svelte.ts";
  import DiagramCanvas from "#lib/features/canvas/diagram-canvas.svelte";
  import CodePane from "#lib/features/code-mode/code-pane.svelte";
  import { CodePaneState } from "#lib/features/code-mode/code-pane-state.svelte.ts";
  import { CodeActions, createCodeCommands } from "#lib/features/code-mode/code-actions.ts";
  import { CodeJump } from "#lib/features/code-mode/code-jump.svelte.ts";
  import { sessionJumpCanvas } from "#lib/features/code-mode/session-jump-canvas.ts";
  import { withCanvasShown } from "#lib/features/code-mode/show-canvas-beside-code.ts";
  import { sessionCodeSource } from "#lib/features/code-mode/session-code-source.ts";
  import CodeSplit from "#lib/features/code-mode/code-split.svelte";
  import {
    commandActions,
    type PaletteAction,
    type PaletteColumnFinder,
    type PaletteTable,
  } from "#lib/features/canvas-ui/command-palette-entries.ts";
  import CommandPalette from "#lib/features/canvas-ui/command-palette.svelte";
  import { shownNameOf } from "#lib/features/canvas-ui/name-with-schema.ts";
  import ExportDialog from "#lib/features/canvas-ui/export-dialog/export-dialog.svelte";
  import ImportDialog from "#lib/features/canvas-ui/import-dialog/import-dialog.svelte";
  import { ImportFlow } from "#lib/features/canvas-ui/import-dialog/import-flow.svelte.ts";
  import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
  import AboutDialog from "#lib/features/canvas-ui/about-dialog.svelte";
  import DocsLinkButton from "#lib/features/canvas-ui/docs-link-button.svelte";
  import SaveToAccountButton from "#lib/features/canvas-ui/save-to-account-button.svelte";
  import ShortcutsSheet from "#lib/features/canvas-ui/shortcuts-sheet.svelte";
  import { loadOpenedLinkLog } from "#lib/features/diagram-links/load-diagram-links.ts";
  import { createDiagramCommands } from "#lib/features/diagrams/create-diagram-commands.ts";
  import { otherDiagrams, type DiagramSwitch } from "#lib/features/diagrams/diagram-switch.ts";
  import DiagramSettingsDialog from "#lib/features/diagrams/diagram-settings-dialog.svelte";
  import {
    DiagramStorageController,
    provideDiagramStorageController,
  } from "#lib/features/diagrams/diagram-storage-controller.svelte.ts";
  import { DiagramTabLock } from "#lib/features/diagrams/diagram-tab-lock.svelte.ts";
  import { dismissFileChangedNotice } from "#lib/features/diagrams/file-changed-notice.ts";
  import FileChangedDialog from "#lib/features/diagrams/file-changed-dialog.svelte";
  import RevisionConflictDialog from "#lib/features/diagrams/revision-conflict-dialog.svelte";
  import {
    receiveTransferredFile,
    transferSearchParameter,
  } from "#lib/features/diagrams/file-transfer.ts";
  import FirstVisitDialog from "#lib/features/diagrams/first-visit-dialog.svelte";
  import { rememberLastDiagram } from "#lib/features/diagrams/last-diagram.ts";
  import { loadSaveToAccount } from "#lib/features/diagrams/load-save-to-account.ts";
  import { newDiagramAddress } from "#lib/features/diagrams/new-diagram-link.ts";
  import PreferencesDialog from "#lib/features/diagrams/preferences-dialog.svelte";
  import ReplaceFileDialog from "#lib/features/diagrams/replace-file-dialog.svelte";
  import SaveAsDialog from "#lib/features/diagrams/save-as-dialog.svelte";
  import {
    moveSearchParameter,
    takeMoveRequest,
  } from "#lib/features/diagrams/save-to-account-request.ts";
  import SavedDiagramsDialog, {
    type SavedDiagramChoice,
  } from "#lib/features/diagrams/saved-diagrams-dialog.svelte";
  import {
    describeSaveStatus,
    linkedFilePath,
    savePlacesFor,
  } from "#lib/features/diagrams/save-places.ts";
  import { SavingPreferences } from "#lib/features/diagrams/saving-preferences.svelte.ts";
  import { ViewPreferences } from "#lib/features/diagrams/view-preferences.svelte.ts";
  import FileDropTarget from "#lib/features/diagrams/file-drop-target.svelte";
  import LeaveWithoutSavingDialog from "#lib/features/diagrams/leave-without-saving-dialog.svelte";
  import MakeCopyDialog from "#lib/features/diagrams/make-copy-dialog.svelte";
  import { newerFileWarning } from "#lib/features/diagrams/newer-file-warning.ts";
  import { openFileInEditor } from "#lib/features/diagrams/open-file-command.ts";
  import OpenWithUnsavedChangesDialog from "#lib/features/diagrams/open-with-unsaved-changes-dialog.svelte";
  import {
    useOpenedFileHandOff,
    type LinkedDiagramFile,
  } from "#lib/features/diagrams/opened-files.ts";
  import {
    usePendingImportHandOff,
    type PendingImport,
  } from "#lib/features/diagrams/pending-imports.ts";
  import { currentTimeIso, describeSavedTime } from "#lib/features/diagrams/saved-time.ts";
  import { shortSessionStarter } from "#lib/features/diagrams/start-short-session.ts";
  import { docsTableAddress } from "#lib/features/docs/docs-addresses.ts";
  import { createEditorExportSource } from "#lib/features/import-export/editor-export-source.ts";
  import { createEditorImportSource } from "#lib/features/import-export/editor-import-source.ts";
  import InspectorPanel from "#lib/features/inspector/inspector-panel.svelte";
  import { dialectChangeIssues } from "#lib/features/issues/dialect-change-issues.ts";
  import { issueFix, type IssueFixContext } from "#lib/features/issues/issue-fixes.ts";
  import IssuesPanel from "#lib/features/issues/issues-panel.svelte";
  import { orderPanelIssues } from "#lib/features/issues/order-panel-issues.ts";
  import type { PanelIssue } from "#lib/features/issues/panel-issue.ts";
  import { DiagramAccess } from "#lib/features/sharing/diagram-access.svelte.ts";
  import {
    loadManageAccessDialog,
    loadShareImage,
    loadShareControls,
    loadSnapshotShare,
  } from "#lib/features/sharing/load-share-controls.ts";
  import {
    ExpandedTables,
    provideExpandedTables,
  } from "#lib/features/tables-panel/expanded-tables.svelte.ts";
  import TablesPanel from "#lib/features/tables-panel/tables-panel.svelte";
  import type { CompareSide } from "#lib/features/version-history/compare/compare-side.ts";
  import { loadCompareMode } from "#lib/features/version-history/compare/load-compare-mode.ts";
  import {
    loadHistoryPanel,
    loadVersionDialogs,
    loadVersionHistoryState,
  } from "#lib/features/version-history/load-history-panel.ts";
  import {
    compareSearchParameter,
    openVersionPage,
    restoreSearchParameter,
  } from "#lib/features/version-history/version-addresses.ts";
  import type { VersionDialog } from "#lib/features/version-history/version-dialog.ts";
  import type { VersionHistoryState } from "#lib/features/version-history/version-history-state.svelte.ts";
  import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { Announcer, setAnnouncerContext } from "#lib/state/announcer.svelte.ts";
  import { CoreSession, provideCoreSession } from "#lib/state/core-session.svelte.ts";
  import { DiagramEnums, provideDiagramEnums } from "#lib/state/diagram-enums.svelte.ts";
  import { DiagramIndex, provideDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { LayoutState, provideLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { MemoryMonitor, provideMemoryMonitor } from "#lib/state/memory-monitor.svelte.ts";
  import { passedMemoryLimits, takeSessionWarning } from "#lib/state/memory-warning.ts";
  import { RenderCache } from "#lib/state/render-cache.svelte.ts";
  import { SelectionState, provideSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { TableCap } from "#lib/state/table-cap.ts";
  import { TableDetails, provideTableDetails } from "#lib/state/table-details.svelte.ts";
  import { TableSearch, provideTableSearch } from "#lib/state/table-search.svelte.ts";
  import { TypeCatalogState, provideTypeCatalog } from "#lib/state/type-catalog.svelte.ts";
  import { ViewportState, provideViewportState } from "#lib/state/viewport-state.svelte.ts";
  import type { ShareImageSender } from "#lib/features/sharing/share-image-sender.ts";
  import type { ThumbnailUploader } from "#lib/features/thumbnails/thumbnail-uploader.ts";
  import type { OpenedFile } from "#lib/storage/file-storage.ts";
  import { ServerStorage } from "#lib/storage/server-storage.ts";
  import { useAppStorage, useDiagramPlace } from "#lib/storage/storage-context.ts";
  import type { VersionInput, VersionSummary } from "#lib/storage/version-storage.ts";

  import { CoreCrashRecovery } from "./core-crash-recovery.ts";
  import DialectMenu from "./dialect-menu.svelte";
  import { useEditorHost } from "./editor-host.svelte.ts";
  import EditorStatePage from "./editor-state-page.svelte";
  import EditorStatusBar from "./editor-status-bar.svelte";
  import EditorTopBar from "./editor-top-bar.svelte";
  import LeftPanel from "./left-panel.svelte";
  import MemorySummary from "./memory-summary.svelte";
  import { showMemoryWarning } from "./memory-warning-toast.ts";
  import RightPanel from "./right-panel.svelte";
  import { followShowOnCanvas } from "./show-on-canvas.svelte.ts";
  import { switchableDialects } from "./switchable-dialects.ts";

  // The route re-creates this component for every diagram id ({#key}), so the id is fixed here.
  let { diagramId }: { diagramId: string } = $props();

  const storage = useAppStorage();
  const place = useDiagramPlace();
  const isOnServer = place.kind === "server";
  /** Keeps this editor open behind the diagram's docs (DC-01.3). */
  const host = useEditorHost();
  // svelte-ignore state_referenced_locally
  const docsAddress = place.docsPath(diagramId);
  const handOff = useOpenedFileHandOff();
  const pendingImports = usePendingImportHandOff();
  // A crashed core worker restarts with the diagram reopened (CR-02.4).
  const crashRecovery = new CoreCrashRecovery(startCoreWorker);
  // One live region says every change, undo and redo (TH-04.3).
  const announcer = setAnnouncerContext(new Announcer());
  const session = provideCoreSession(new CoreSession(crashRecovery.client(), announcer));
  if (place.readTableCap !== undefined) {
    session.tableCap = new TableCap(place.readTableCap(), () => void saveToAccount());
  }
  const startShortSession = shortSessionStarter(place);
  // The server's own calls (thumbnails), null for diagrams kept in this browser. The build's constant
  // comes first, so the static build has none of ServerStorage.
  const serverStorage =
    isServerMode && storage.diagrams instanceof ServerStorage ? storage.diagrams : null;
  /** Who can look at the diagram (SH-02), null for diagrams kept in this browser. */
  const access =
    serverStorage === null
      ? null
      : new DiagramAccess({
          // Going private and New link delete the image on the server (SH-04.3).
          setVisibility: async (visibility) => {
            const stored = await serverStorage.setVisibility(diagramId, visibility);
            sendShareImage();
            return stored;
          },
          makeNewLink: async () => {
            const stored = await serverStorage.makeNewLink(diagramId);
            sendShareImage();
            return stored;
          },
        });
  const controller = provideDiagramStorageController(
    new DiagramStorageController({
      session,
      storage: storage.diagrams,
      files: storage.files,
      fileLinks: storage.fileLinks,
      recoveryDrafts: storage.recoveryDrafts,
      persistence: storage.persistence,
      // Static mode's File menu switch; server mode reads the diagram's setting (DM-03.4).
      isAutosaveOn: () => savingPreferences.isAutosaveOn,
      isServerStorage: isOnServer,
      afterServerSave: (savedDiagramId) => noteServerSave(savedDiagramId),
      onFileChanged: (notice) => diagramCommands.tellFileChanged(notice),
    }),
  );
  crashRecovery.attach({
    session,
    controller,
    clientVersion: appVersion,
    onRestored: () => toast(messages.coreCrash.restored),
  });
  // svelte-ignore state_referenced_locally
  const tabLock = new DiagramTabLock(place.rememberedName(diagramId));
  // Presenting makes the diagram read-only for every action, the canvas and paste (CV-20.2).
  // While it is moved to an account nothing changes it either, so no edit is left behind (PG-03.4).
  const isEditable = () =>
    !session.isReadOnly && tabLock.isEditingHere && !layout.isPresenting && accountMove === null;
  // A file from a newer format_version opens read-only, with the core's reason (PG-09.4).
  const readOnlyFileWarning = $derived(newerFileWarning(session.isReadOnly, session.warnings));

  const layout = provideLayoutState(new LayoutState());
  const codePaneState = new CodePaneState(
    sessionCodeSource(session, () => layout.gridStep),
    { onRewritten: (message) => toast.warning(message) },
  );
  session.codeWriter = codePaneState.sync;
  /** While the code has errors the schema waits, so the two cannot drift apart (CM-04.7). */
  const schemaPause = () =>
    codePaneState.sync.errorCount > 0 ? codeModeMessages.schemaPaused : null;
  // Server mode has no Save as (D2 of the server-saving plan): Export writes the file.
  const openSaveToFile = () => (isOnServer ? layout.openExport() : layout.openSaveAs());
  /** Share where it gives a snapshot link; a DBML link that is too long offers that (CM-11.2). */
  let snapshotShare = $state.raw<{ openDialog: () => Promise<void> } | null>(null);
  const codeActions = new CodeActions(codePaneState.sync, {
    diagramName: () => session.diagramName,
    dialect: () => session.dialect,
    isEditable,
    appAddress: () => new URL(resolve("/"), location.origin).href,
    saveToFile: openSaveToFile,
    snapshotLink: () => snapshotShare?.openDialog ?? null,
  });
  const isSchemaEditable = () => isEditable() && schemaPause() === null;
  const index = provideDiagramIndex(new DiagramIndex());
  const renderCache = new RenderCache();
  // The memory panel (PF-02, D12) measures only while it is shown and a diagram is open.
  const memoryMonitor = provideMemoryMonitor(
    new MemoryMonitor(
      () => session.readStats(),
      () => renderCache.objects.size,
    ),
  );
  $effect(() => {
    const isMeasuring = layout.isMemoryPanelShown && session.documentId !== null;
    untrack(() => {
      if (isMeasuring) {
        memoryMonitor.start();
      } else {
        memoryMonitor.stop();
      }
    });
  });
  const passedLimits = $derived(
    layout.isMemoryPanelShown ? passedMemoryLimits(memoryMonitor.snapshot) : [],
  );
  $effect(() => {
    if (passedLimits.length > 0 && takeSessionWarning()) {
      showMemoryWarning(() => layout.setColumnDisplay("names"), openSaveToFile);
    }
  });
  const selection = provideSelectionState(new SelectionState());
  // svelte-ignore state_referenced_locally
  const viewport = provideViewportState(new ViewportState(place.rememberedName(diagramId)));
  const codeJump = new CodeJump(
    codePaneState.sync,
    sessionJumpCanvas({ session, index, selection, viewport, layout }),
  );
  codeJump.followCanvas();
  const details = provideTableDetails(new TableDetails(session));
  const namedEnums = provideDiagramEnums(new DiagramEnums(session));
  const expandedTables = provideExpandedTables(new ExpandedTables());
  const tableSearch = provideTableSearch(
    new TableSearch((query, limit) => session.search(query, limit, "contains")),
  );
  const actions = provideTableActions(
    new TableActions({ session, index, selection, layout, isEditable, schemaPause }),
  );
  const catalog = provideTypeCatalog(new TypeCatalogState());
  const columnActions = provideColumnActions(
    new ColumnActions({ session, index, selection, catalog, namedEnums, isEditable, schemaPause }),
  );
  const indexActions = provideIndexActions(
    new IndexActions({ session, index, selection, isEditable, schemaPause }),
  );
  const relationshipActions = provideRelationshipActions(
    new RelationshipActions({ session, selection, isEditable, schemaPause }),
  );
  const dialectActions = new DialectActions({ session, isEditable, schemaPause });
  // What the Issues panel's one-click fixes read and send (EX-12.5): names from the light index,
  // details through the session, each fix one undoable change.
  const issueFixContext: IssueFixContext = {
    dialect: () => session.dialect as Dialect | "",
    tableName: (tableId) => shownNameOf(index.get(tableId)) || undefined,
    loadedTable: (tableId) => details.table(tableId),
    tableDetail: async (tableId) => {
      const detail = await session.objectDetail(tableId).catch(() => null);
      return detail?.kind === "table" ? detail.table : null;
    },
    applyOperations: (label, operations, editedTableId) =>
      applyEdit({ session, selection, isEditable, schemaPause }, label, operations, editedTableId),
    newId: () => newObjectId(),
    link: (source, target, names) => relationshipActions.link(source, target, names, false, false),
  };
  const notesAndGroups = provideNoteAndGroupActions(
    new NoteAndGroupActions({ session, index, selection, isEditable, schemaPause }),
  );
  const clipboard = provideClipboardActions(
    new ClipboardActions({
      session,
      index,
      selection,
      tables: actions,
      notesAndGroups,
      isEditable,
      schemaPause,
    }),
  );
  const canvas = provideCanvasState(
    new CanvasState({
      openIssues: () => layout.showRightPanelTab("issues"),
      // A note added here opens for writing, as in the design preview (SN-01).
      addNoteAt: (position) => void addNoteForWriting(position),
      toggleTableCollapsed: (tableId) => {
        const table = renderCache.objects.get(tableId);
        if (table?.kind === "table") {
          void actions.setTablesCollapsed([tableId], !table.collapsed);
        }
      },
      toggleTableLocked: (tableId) => {
        const table = renderCache.objects.get(tableId);
        if (table?.kind === "table") {
          void actions.setTablesLocked([tableId], !table.locked);
        }
      },
      // Opens its group's folder if it is closed and scrolls to it (NV-02.3).
      revealTableInList: (tableId) => {
        selection.select(tableId);
        layout.showLeftPanelTab("tables");
        expandedTables.reveal(tableId);
      },
      showTableInCode: (tableId) => codeJump.showInCode(tableId),
      // The canvas view sets the resize handlers, which keep the gesture's box until the core
      // answers.
      showTableBox: () => {},
      resizeTable: async () => {},
      fitTableWidth: () => {},
      stepTableWidth: () => {},
      viewTableDocs: (tableId) => {
        const table = index.get(tableId);
        if (table) {
          const { name, schema_name: schemaName } = table;
          // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
          void goto(docsTableAddress(docsAddress, { schemaName, name }));
        }
      },
      editColumn: (tableId, columnId) => {
        selection.select(tableId);
        layout.showLeftPanelTab("tables");
        selection.selectColumn(tableId, columnId);
        columnActions.columnNameToFocus = columnId;
      },
      selectColumn: (tableId, columnId) => selection.selectColumn(tableId, columnId),
      selectRelationship: (relationshipId) => selection.selectRelationship(relationshipId),
      bendRelationship: (relationshipId, bend) => relationshipActions.setBend(relationshipId, bend),
      shapeRelationshipLine: (relationshipId, route) =>
        relationshipActions.setRoute(relationshipId, route),
      // The canvas view sets the menu handler, which places the menu at the pointer, the
      // group move, note selection and note resize gestures, and scrolling at the view's edge.
      openRelationshipMenu: () => {},
      startGroupMove: () => {},
      selectNote: () => {},
      startNoteResize: () => {},
      scrollAtEdgeDuring: () => {},
      stopScrollAtEdge: () => {},
      diagramPointAt: (pointer) => ({ x: pointer.clientX, y: pointer.clientY }),
    }),
  );

  /** Adds a note, selects it and opens it for writing, as the design preview does (SN-01). */
  async function addNoteForWriting(position: { x: number; y: number }): Promise<void> {
    const noteId = await notesAndGroups.addNoteAt(position);
    if (noteId) {
      selection.select(noteId);
      canvas.noteToEdit = noteId;
    }
  }

  // Save to account (PG-03), for the diagrams a server's playground keeps in this browser.
  const canSaveToAccount = loadSaveToAccount !== undefined && !isOnServer;
  let accountMove = $state.raw<{ isBackFromSigningIn: boolean } | null>(null);
  let SaveToAccount = $state.raw<Awaited<ReturnType<NonNullable<typeof loadSaveToAccount>>> | null>(
    null,
  );

  async function saveToAccount({ isBackFromSigningIn = false } = {}) {
    if (loadSaveToAccount === undefined || accountMove !== null) {
      return;
    }
    const labels = editorMessages.saveToAccount;
    if (!diagramCommands.canSave()) {
      toast.error(labels.notSaved, {
        description: tabLock.isEditingHere ? messages.saving.readOnly : messages.tabLock.message,
      });
      return;
    }
    // The offer's draft goes with the browser's copy, so it is answered before.
    if (controller.recoveryDraft !== null) {
      toast.error(labels.notSaved, { description: labels.recoverFirst });
      return;
    }
    accountMove = { isBackFromSigningIn };
    try {
      SaveToAccount = await loadSaveToAccount();
    } catch {
      accountMove = null;
      toast.error(labels.notSaved, { description: messages.accountPages.unreachable });
    }
  }

  let isSettingsOpen = $state(false);
  /**
   * The place Save as used last (PG-11.2), where new diagrams are saved and whether the first visit
   * asks (PG-11.4), remembered in this browser.
   */
  const savingPreferences = new SavingPreferences();
  /** Optimized view (CV-25.1), remembered in this browser; Preferences shows it in both modes. */
  const viewPreferences = new ViewPreferences();
  // Server mode never asks where new diagrams are saved: the server is the only place (D2).
  let isFirstVisitOpen = $state(!isOnServer && savingPreferences.shouldAskOnFirstVisit);
  let isPreferencesOpen = $state(false);
  let isShortcutsSheetOpen = $state(false);
  let isAboutDialogOpen = $state(false);
  let isCommandPaletteOpen = $state(false);
  const diagramCommands = createDiagramCommands({
    controller,
    session,
    startSession: startShortSession,
    gridStep: () => layout.gridStep,
    diagrams: storage.diagrams,
    files: storage.files,
    handOff,
    // svelte-ignore state_referenced_locally
    diagramId,
    isReadOnly: () => !isEditable(),
    openSettings: () => (isSettingsOpen = true),
    openSaveAs: () => layout.openSaveAs(),
    openMakeCopy: () => void openMakeCopy(),
    closeSaveAs: () => layout.closeSaveAs(),
    rememberSavePlace: (choice) => savingPreferences.update({ lastSavePlace: choice.place }),
    openDiagram: (copyId, openOptions) => {
      // SV-06.10's Save as a copy: the copy holds this tab's changes, so leaving asks nothing.
      if (openOptions?.isLeavingChanges) {
        isLeaveConfirmed = true;
      }
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
      return goto(place.diagramPath(copyId));
    },
    now: currentTimeIso,
    place,
    isOnServer,
  });
  // Server mode (DM-01.6): a thumbnail after saves, rendered and uploaded by an uploader loaded
  // with the first save, so the static build never loads it.
  let thumbnailUploader: ThumbnailUploader | null = null;
  let thumbnailUploaderLoading: Promise<ThumbnailUploader> | null = null;
  let isEditorClosed = false;

  function loadThumbnailUploader(): Promise<ThumbnailUploader> {
    thumbnailUploaderLoading ??= Promise.all([
      import("#lib/features/thumbnails/thumbnail-uploader.ts"),
      import("#lib/features/thumbnails/diagram-thumbnail-image.ts"),
    ]).then(([{ ThumbnailUploader }, { renderDiagramThumbnail }]) => {
      const uploader = new ThumbnailUploader({
        render: () =>
          renderDiagramThumbnail({
            session,
            index,
            canvasLook: () => ({ gridStyle: layout.gridStyle, lineLabels: layout.lineLabels }),
          }),
        upload: async (revision, image) => {
          await serverStorage?.uploadThumbnail(diagramId, revision, image);
        },
      });
      if (isEditorClosed) {
        uploader.stop();
      }
      thumbnailUploader = uploader;
      return uploader;
    });
    return thumbnailUploaderLoading;
  }

  let shareImageLoading: Promise<ShareImageSender> | null = null;

  /**
   * Sends the image of a public diagram as it is saved (SH-04.2). What draws it is loaded with the
   * first one and has its own core session, so leaving the editor does not stop it.
   */
  function sendShareImage() {
    if (
      serverStorage === null ||
      loadShareImage === undefined ||
      serverStorage.accessOf(diagramId)?.visibility !== "public"
    ) {
      return;
    }
    shareImageLoading ??= loadShareImage().then(({ createShareImageSender }) =>
      createShareImageSender({
        storage: serverStorage,
        diagramId,
        canvasLook: () => ({ gridStyle: layout.gridStyle, lineLabels: layout.lineLabels }),
      }),
    );
    shareImageLoading
      .then((sender) => sender.request())
      // The next save loads it again (SH-04.5).
      .catch(() => (shareImageLoading = null));
  }

  /** After each server save: its thumbnail, with the revision the server answered (DM-01.6). */
  function noteServerSave(savedDiagramId: string) {
    const revision = serverStorage?.revisionOf(savedDiagramId) ?? null;
    if (savedDiagramId !== diagramId || revision === null) {
      return;
    }
    // A diagram opened from a file can be shared from its first save on.
    access?.take(serverStorage?.accessOf(diagramId) ?? null);
    void loadThumbnailUploader()
      .then((uploader) => uploader.saved(revision))
      .catch(() => undefined);
    sendShareImage();
  }

  /** Whether a thumbnail waits or renders, so leaving inside the app finishes it first. */
  function hasThumbnailWork(): boolean {
    return thumbnailUploaderLoading !== null && (thumbnailUploader?.hasPendingWork ?? true);
  }

  /** Before leaving: the last save's thumbnail is rendered while the session is still open. */
  async function finishThumbnail() {
    if (!thumbnailUploaderLoading) {
      return;
    }
    try {
      await (await thumbnailUploaderLoading).flush();
    } catch {
      // A thumbnail never keeps the editor from closing (DM-01.6).
    }
  }

  // Version history (VH-01, VH-02, VH-04) over the build's version storage. Its classes, like its dialogs,
  // are loaded when versions are first needed, so they are not part of the first load.
  let versionHistory = $state.raw<VersionHistoryState | null>(null);
  let versionHistoryLoading: Promise<VersionHistoryState> | null = null;
  let versionDialog = $state.raw<VersionDialog | null>(null);
  /** The dialogs are loaded when one is first opened, and then stay on the page. */
  let areVersionDialogsNeeded = $state(false);
  const isHistoryShown = $derived(
    controller.status === "ready" &&
      layout.isRightPanelOpen &&
      layout.rightPanelTab === "history" &&
      !layout.isPresenting,
  );

  /** Why versions cannot be tagged, restored or deleted here, or null when they can. */
  function versionsReadOnlyReason(): string | null {
    if (controller.status !== "ready") {
      return messages.editorStates.loading;
    }
    if (accountMove !== null) {
      return editorMessages.saveToAccount.saving;
    }
    return readOnlyFileWarning ?? (tabLock.isEditingHere ? null : messages.tabLock.message);
  }

  function openVersionHistory(): Promise<VersionHistoryState> {
    versionHistoryLoading ??= loadVersionHistoryState()
      .then(({ VersionHistoryState, saveBeforeTagging, replaceWithVersion }) => {
        const state = new VersionHistoryState({
          diagramId,
          openStorage: storage.versions,
          saveDiagram: () =>
            saveBeforeTagging({
              controller,
              askSaveAs,
              reportSaveResult: diagramCommands.reportSaveResult,
              isOnServer,
            }),
          readOnlyReason: versionsReadOnlyReason,
          reportConflict: (error) => controller.reportVersionConflict(error),
          replaceDocument: (documentText) =>
            replaceWithVersion(
              {
                session,
                controller,
                onReplaced: () => {
                  selection.clear();
                  // An earlier switch's report is about columns that are not here any more.
                  dialectActions.switchReport = null;
                },
                reportSaveResult: diagramCommands.reportSaveResult,
              },
              documentText,
            ),
          isOnServer,
        });
        if (isEditorClosed) {
          state.close();
        }
        versionHistory = state;
        return state;
      })
      .catch((error: unknown) => {
        versionHistoryLoading = null;
        throw error;
      });
    return versionHistoryLoading;
  }

  // The list is read each time the History tab is shown, so it has what another browser tagged.
  $effect(() => {
    if (!isHistoryShown) {
      return;
    }
    untrack(() => {
      openVersionHistory()
        .then((state) => state.load())
        .catch(() => toast.error(editorMessages.versionHistory.notLoaded));
    });
  });

  function openVersionDialog(dialog: VersionDialog) {
    areVersionDialogsNeeded = true;
    versionDialog = dialog;
  }

  /** Resolves the wait for Save as, which opens over a Tag a version that waits (VH-01.2). */
  let noteSaveAsClosed: (() => void) | null = null;

  function askSaveAs(): Promise<void> {
    layout.openSaveAs();
    return new Promise((resolveClosed) => {
      noteSaveAsClosed = resolveClosed;
    });
  }

  $effect(() => {
    if (!layout.isSaveAsDialogOpen) {
      noteSaveAsClosed?.();
      noteSaveAsClosed = null;
    }
  });

  /**
   * Runs one change of the versions for its dialog, which closes once it worked; otherwise it
   * stays open and says the answered problem.
   */
  async function changeVersions(
    change: (state: VersionHistoryState) => Promise<string | null>,
    doneMessage: string,
  ): Promise<string | null> {
    let state: VersionHistoryState;
    try {
      state = await openVersionHistory();
    } catch {
      return editorMessages.versionHistory.notLoaded;
    }
    const problem = await change(state);
    if (problem === null) {
      versionDialog = null;
      toast(doneMessage);
    }
    return problem;
  }

  const tagVersion = (input: VersionInput) =>
    changeVersions((state) => state.tag(input), editorMessages.versionHistory.tagged(input.name));
  const deleteVersion = (version: VersionSummary) =>
    changeVersions(
      (state) => state.remove(version),
      editorMessages.versionHistory.deleted(version.name),
    );

  const restoreVersion = (version: VersionSummary, isCurrentTaggedFirst: boolean) =>
    changeVersions(
      (state) => state.restore(version, isCurrentTaggedFirst),
      editorMessages.versionHistory.restored(version.name),
    );

  /**
   * The version a version's page asked to restore (`?restore=`, VH-04.1), until the question is
   * asked: once the diagram can be changed here, so after Edit here while another tab has it open,
   * and after the recovery offer is answered, since restoring saves.
   */
  let versionIdToRestore = $state<string | null>(null);
  let isTakingOverEditing = $state(false);
  $effect(() => {
    const versionId = versionIdToRestore;
    if (
      versionId === null ||
      versionsReadOnlyReason() !== null ||
      isTakingOverEditing ||
      controller.recoveryDraft !== null ||
      isFirstVisitOpen
    ) {
      return;
    }
    untrack(() => {
      versionIdToRestore = null;
      void askToRestore(versionId);
    });
  });

  async function askToRestore(versionId: string): Promise<void> {
    const labels = editorMessages.versionHistory;
    let state: VersionHistoryState;
    try {
      state = await openVersionHistory();
    } catch {
      toast.error(labels.notLoaded);
      return;
    }
    const found = await state.find(versionId);
    if (isEditorClosed) {
      return;
    }
    if (typeof found === "string") {
      toast.error(found);
    } else if (found !== null) {
      openVersionDialog({ kind: "restore", version: found });
    } else {
      toast.error(isOnServer ? labels.versionNotFoundOnServerTitle : labels.versionNotFoundTitle, {
        description: isOnServer ? labels.versionNotFoundOnServerText : labels.versionNotFoundText,
      });
    }
  }

  /**
   * Takes `?restore=`, `?compare=` and `?move=` off the address, so a reload asks for nothing, and
   * returns the versions' ids.
   */
  function takeRequestedVersionIds(): { toRestore: string | null; toCompare: string | null } {
    const address = new URL(page.url.href);
    const toRestore = address.searchParams.get(restoreSearchParameter);
    const toCompare = address.searchParams.get(compareSearchParameter);
    const isMoveNamed = address.searchParams.has(moveSearchParameter);
    if (toRestore !== null || toCompare !== null || isMoveNamed) {
      address.searchParams.delete(moveSearchParameter);
      address.searchParams.delete(restoreSearchParameter);
      address.searchParams.delete(compareSearchParameter);
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
      replaceState(address, page.state);
    }
    return { toRestore, toCompare };
  }

  /**
   * The version compare mode was opened with (VH-05), over the editor, which stays as it was behind
   * it, out of reach. It starts against the open diagram; other sides are chosen in it (VH-08.2).
   */
  type ComparedVersion = {
    summary: VersionSummary;
    CompareMode: Awaited<ReturnType<typeof loadCompareMode>>["default"];
    history: VersionHistoryState;
    readSide: (side: CompareSide) => Promise<ArrayBuffer | string>;
  };
  let comparedVersion = $state.raw<ComparedVersion | null>(null);
  /** Whether the open diagram is a side: compare mode closes when it is opened again or taken over. */
  let isCurrentCompared = $state(true);
  const openDiagramNow = () => ({
    openCount: session.openCount,
    wasEditingHere: tabLock.isEditingHere,
  });
  /** What the open diagram was when compare mode read it last. */
  let comparedDiagram = $state.raw({ openCount: 0, wasEditingHere: false });
  /** From a version's page: the first visit's question waits until compare mode is left. */
  let isCompareRequested = $state(page.url.searchParams.has(compareSearchParameter));
  let lastCompareRequest = 0;

  /** Compare with current (VH-02.3, VH-03.1), also where the diagram cannot be changed. */
  async function compareWithCurrent(versionId: string): Promise<void> {
    lastCompareRequest += 1;
    const compareRequest = lastCompareRequest;
    const isDropped = () => isEditorClosed || compareRequest !== lastCompareRequest;
    try {
      const [history, { default: CompareMode }] = await Promise.all([
        openVersionHistory(),
        loadCompareMode(),
      ]);
      const version = await history.readForComparison(versionId);
      if (isDropped()) {
        return;
      }
      if (typeof version === "string") {
        toast.error(version);
        return;
      }
      // From a version's page the list was never asked for.
      void history.load();
      const readSide = async (side: CompareSide) => {
        try {
          if (side.kind === "current") {
            comparedDiagram = openDiagramNow();
            return await controller.readOpenDocument();
          }
          if (side.versionId === version.summary.id) {
            return version.bytes;
          }
          const otherVersion = await history.readForComparison(side.versionId);
          return typeof otherVersion === "string" ? otherVersion : otherVersion.bytes;
        } catch {
          return editorMessages.versionHistory.compare.failed;
        }
      };
      isCurrentCompared = true;
      comparedDiagram = openDiagramNow();
      comparedVersion = { summary: version.summary, CompareMode, history, readSide };
    } catch {
      if (!isDropped()) {
        toast.error(editorMessages.versionHistory.compare.failed);
      }
    } finally {
      isCompareRequested = false;
    }
  }

  async function exitCompare(): Promise<void> {
    const versionId = comparedVersion?.summary.id;
    comparedVersion = null;
    await tick();
    document.getElementById(`version-row-${versionId}`)?.focus();
  }

  // The diagram behind compare mode was opened again (a core restart, a conflict's Reload) or
  // another tab took the editing over: the comparison is no longer with what is open here. Two
  // versions stay as they are.
  $effect(() => {
    if (comparedVersion === null || !isCurrentCompared) {
      return;
    }
    const labels = editorMessages.versionHistory.compare;
    let reason: string;
    if (controller.status !== "ready" || session.openCount !== comparedDiagram.openCount) {
      reason = labels.closedByReopening;
    } else if (comparedDiagram.wasEditingHere && !tabLock.isEditingHere) {
      reason = labels.closedByTakeOver;
    } else {
      return;
    }
    untrack(() => {
      void exitCompare();
      toast(reason);
    });
  });

  /** What compare mode offers; the version it was opened with also before the list has come. */
  const versionsToCompare = $derived.by(() => {
    if (comparedVersion === null) {
      return [];
    }
    const { history, summary } = comparedVersion;
    return history.versions.some(({ id }) => id === summary.id)
      ? history.versions
      : [summary, ...history.versions];
  });

  /** File > Import (IM-01): read and applied by the editor's own core session. */
  const importFlow = new ImportFlow(createEditorImportSource({ session, layout, index, viewport }));
  /** The open diagram with its unsaved changes, for the docs and the data dictionary. */
  const readOpenDiagram = async (options?: { waitsForCode: boolean }): Promise<Diagram> =>
    JSON.parse(new TextDecoder().decode(await controller.readOpenDocument(options)));
  /** File > Export (EX-01): written by the editor's own core session. */
  const exportSource = createEditorExportSource({
    session,
    index,
    canvasLook: () => ({ gridStyle: layout.gridStyle, lineLabels: layout.lineLabels }),
    readDocument: () => readOpenDiagram(),
  });
  const exportGroups = $derived(
    index.groups.map((group) => ({
      id: group.id,
      name: group.name,
      tableCount: index.tableCountOf(group.id),
    })),
  );
  const exportSelectedTableIds = $derived(
    selection.selectedIds.filter((id) => index.get(id)?.kind === "table"),
  );

  const commands = provideCommandRegistry(new CommandRegistry());
  const editorCommandList = createEditorCommands({
    diagramCommands,
    actions,
    columnActions,
    relationshipActions,
    indexActions,
    clipboard,
    notesAndGroups,
    addNoteForWriting: (position) => void addNoteForWriting(position),
    lineTableIds: (relationshipId) => {
      const line = renderCache.objects.get(relationshipId);
      return line?.kind === "relationship" ? [line.from.table_id, line.to.table_id] : [];
    },
    setCommentsShown: (isShown) => void setCommentsShown(isShown),
    openShortcutsSheet: () => (isShortcutsSheetOpen = true),
    openAboutDialog: () => (isAboutDialogOpen = true),
    openPreferences: () => (isPreferencesOpen = true),
    openFromDevice,
    openFromBrowser: () => void openFromBrowser(),
    tagVersion: () => openVersionDialog({ kind: "tag" }),
    autosave: {
      isOn: () => savingPreferences.isAutosaveOn,
      toggle: () => savingPreferences.update({ isAutosaveOn: !savingPreferences.isAutosaveOn }),
    },
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    closeDiagram: () => void goto(place.listPath),
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    startNewDiagram: () => void goto(newDiagramAddress(place.listPath)),
    canvas,
    index,
    layout,
    selection,
    viewport,
    saveToAccount: canSaveToAccount ? () => void saveToAccount() : undefined,
    isEditable,
    schemaPause,
    isOnServer,
  });
  const codeCommands = createCodeCommands(codeActions);
  commands.register(...editorCommandList, ...codeCommands, {
    id: "view.docs",
    label: editorMessages.docs.open,
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    run: () => void goto(docsAddress),
  });

  // The command palette (NV-03.1) lists the design preview's view actions first, with its
  // labels, then every other menu command that can run now.
  const paletteLabels = messages.commandPalette.actions;
  /** Registry commands the palette lists in its own place, with the preview's labels. */
  const paletteLeadCommandIds = new Set<string>([
    "view.present",
    "view.focusMode",
    "view.zoomToSelection",
    "view.collapseAllTables",
    "view.expandAllTables",
  ]);

  function commandAction(commandId: CommandId, label?: string): PaletteAction[] {
    const command = commands.find(commandId);
    if (!command?.run || !(command.isAvailable?.() ?? true)) {
      return [];
    }
    return [
      {
        key: `command:${commandId}`,
        label: label ?? command.label,
        shortcut: command.shortcut,
        run: () => commands.run(commandId),
      },
    ];
  }

  const paletteActions = $derived<PaletteAction[]>([
    ...commandAction("view.present", paletteLabels.present),
    ...commandAction("view.focusMode"),
    {
      key: "columns-all",
      label: paletteLabels.columnsAll,
      run: () => layout.setColumnDisplay("all"),
    },
    {
      key: "columns-keys",
      label: paletteLabels.columnsKeys,
      run: () => layout.setColumnDisplay("keys"),
    },
    {
      key: "columns-names",
      label: paletteLabels.columnsNames,
      run: () => layout.setColumnDisplay("names"),
    },
    {
      key: "labels-none",
      label: paletteLabels.labelsNone,
      run: () => layout.setLineLabels("none"),
    },
    {
      key: "labels-kind",
      label: paletteLabels.labelsKind,
      run: () => layout.setLineLabels("kind"),
    },
    {
      key: "labels-name",
      label: paletteLabels.labelsName,
      run: () => layout.setLineLabels("name"),
    },
    ...commandAction("view.zoomToSelection"),
    {
      key: "reset-positions",
      label: messages.resetAllPositions,
      run: () => (layout.isResetPositionsDialogOpen = true),
    },
    ...commandAction("view.collapseAllTables", messages.collapseAllCanvasTables),
    ...commandAction("view.expandAllTables", messages.expandAllCanvasTables),
    ...commandActions(codeCommands),
    ...commandActions(editorCommandList, paletteLeadCommandIds),
    ...commandAction("view.docs"),
  ]);
  const paletteTables = $derived<PaletteTable[]>(
    index.tables.map((table) => ({
      id: table.id,
      name: shownNameOf(table),
      columnCount: table.column_count,
    })),
  );
  /** How many columns the palette lists for a search, as the preview does. */
  const paletteColumnLimit = 10;
  /**
   * Columns for a palette search, from the core: `table.column` contains the search, in diagram
   * order (NV-03.1). The core lists matching tables too, so asking for one more result per table
   * still leaves room for every column the palette shows.
   */
  const findPaletteColumns: PaletteColumnFinder = async (search) => {
    const matches = await session
      .search(search, index.tables.length + paletteColumnLimit, "qualified")
      .catch(() => []);
    return matches
      .filter((match) => match.kind === "column")
      .slice(0, paletteColumnLimit)
      .map((match) => ({
        id: match.id,
        tableId: match.table_id,
        tableName: shownNameOf(index.get(match.table_id)),
        name: match.name,
        type: match.column_type ?? "",
      }));
  };

  /** What the page says in place of the editor when the diagram could not be opened. */
  const openingProblem = $derived.by(() => {
    if (controller.status === "loading") {
      return null;
    }
    const labels = messages.editorStates;
    if (controller.status !== "not_found") {
      return { title: labels.failedTitle, text: controller.loadProblem };
    }
    return isOnServer
      ? { title: labels.notFoundOnServerTitle, text: labels.notFoundOnServerText }
      : { title: labels.notFoundTitle, text: labels.notFoundText };
  });

  const diagramName = $derived(
    controller.status === "ready" ? controller.diagramName : messages.editorTitle(diagramId),
  );

  /**
   * The core's issues, each pointed at the first table it names and listed table by table
   * (EX-12.2), after the last dialect switch's columns without an exact match (DB-14.2), as the
   * design preview lists them.
   */
  const issues = $derived.by((): PanelIssue[] => {
    const entries = index.entries;
    const switchIssues = dialectChangeIssues(
      dialectActions.switchReport,
      session.dialect,
      messages.dialectNames[session.dialect as Dialect] ?? session.dialect,
      (tableId) => entries.get(tableId)?.kind === "table",
    );
    const listed = [
      ...session.issues.errors.map((issue) => ({ issue, severity: "error" as const })),
      ...session.issues.warnings.map((issue) => ({ issue, severity: "warning" as const })),
    ];
    const coreIssues = listed.map(({ issue, severity }, position): PanelIssue => {
      const table = issue.object_ids
        .map((objectId) => entries.get(objectId))
        .find((entry) => entry?.kind === "table");
      return {
        id: `${issue.code}-${position}`,
        severity,
        message: issue.message,
        tableId: table?.id,
        tableName: table && shownNameOf(table),
        // Built when the panel draws the row (it draws only the rows in view, PF-01.3), so a
        // diagram with thousands of issues never reads their tables' details here (EX-12.5).
        get fix() {
          return isSchemaEditable() ? issueFix(issue, issueFixContext) : undefined;
        },
      };
    });
    return orderPanelIssues(
      switchIssues,
      coreIssues,
      index.tables.map((table) => table.id),
    );
  });

  // The core's events keep the light index, the render cache, the panels and the selection current.
  const stopListening = session.onChange((change) => {
    index.applyChange(change);
    renderCache.applyChange(change);
    details.applyChange(change);
    namedEnums.applyChange(change);
    selection.forget(change.removed);
  });

  /** Counts documents whose light index has loaded; the canvas starts a fresh view on each. */
  let documentVersion = $state(0);
  $effect(() => {
    const openCount = session.openCount;
    if (openCount === 0) {
      return;
    }
    untrack(() => {
      details.clear();
      codePaneState.forgetPlace();
      dialectActions.switchReport = null;
      access?.take(serverStorage?.accessOf(diagramId) ?? null);
      void namedEnums.load();
      selection.clear();
      // A diagram with Table comments collapsed opens with comments hidden (DM-05.5).
      layout.showCommentsAsDiagramSays(session.areCommentsCollapsed);
      // The core sizes tables with comments shown or not (CO-12.3) before the index loads.
      void session
        .setCommentsShown(layout.areCommentsShown)
        .catch(() => {})
        .then(() => index.load(session))
        .then(() => (documentVersion = openCount));
    });
  });

  /** Shows or hides comments on the canvas (CO-12.3): the core resizes tables, then they redraw. */
  async function setCommentsShown(isShown: boolean): Promise<void> {
    layout.setCommentsShown(isShown);
    await redrawWithComments();
  }

  /** The core resizes tables for the layout's Show comments, then the index and canvas redraw. */
  async function redrawWithComments(): Promise<void> {
    await session.setCommentsShown(layout.areCommentsShown).catch(() => {});
    await index.load(session);
    renderCache.requestRefresh();
  }

  // Table comments collapsed changed by Diagram settings, undo or redo applies at once (DM-05.5).
  // The open effect handles each opening, so the first value after an opening is only noted.
  let lastSeenOpenCount = 0;
  let lastSeenCommentsCollapsed = false;
  $effect(() => {
    const areCommentsCollapsed = session.areCommentsCollapsed;
    const openCount = session.openCount;
    if (openCount === 0) {
      return;
    }
    if (openCount !== lastSeenOpenCount) {
      lastSeenOpenCount = openCount;
      lastSeenCommentsCollapsed = areCommentsCollapsed;
      return;
    }
    if (areCommentsCollapsed === lastSeenCommentsCollapsed) {
      return;
    }
    lastSeenCommentsCollapsed = areCommentsCollapsed;
    untrack(() => {
      layout.showCommentsAsDiagramSays(areCommentsCollapsed);
      void redrawWithComments();
    });
  });

  $effect(() => {
    canvas.isEditable = isEditable();
    canvas.schemaPauseReason = schemaPause();
  });

  // The open diagram's dialect, and after a switch (DB-14.1), its undo or redo, the new one's
  // types for the picker.
  $effect(() => {
    const dialect = session.dialect;
    if (dialect && session.openCount > 0) {
      untrack(() => void catalog.load(session, dialect));
    }
  });

  // Each table's issue count for the badge in its header, as the design preview shows (CV-23.1).
  $effect(() => {
    const counts: Record<string, number> = {};
    for (const issue of issues) {
      if (issue.tableId) {
        counts[issue.tableId] = (counts[issue.tableId] ?? 0) + 1;
      }
    }
    canvas.issueCountByTable = counts;
  });

  // Several selected tables show the Inspector, which lists them, as the design preview does
  // (SE-06.2), when the left panel is open. The switch comes in a task of its own after the one
  // that selected them: hiding the Tables list takes the browser time in proportion to the whole
  // list, so the canvas answers the lasso first and neither task runs long (PF-01.5). A newer
  // selection before then cancels it.
  $effect(() => {
    const selectedIds = selection.selectedIds;
    const tableCount = untrack(
      () => selectedIds.filter((id) => index.get(id)?.kind === "table").length,
    );
    if (tableCount <= 1) {
      return;
    }
    const switchTimer = setTimeout(() => {
      if (layout.isLeftPanelOpen) {
        layout.setLeftPanelTab("inspector");
      }
    }, 0);
    return () => clearTimeout(switchTimer);
  });

  // The docs read the open diagram, with its unsaved changes, for as long as it is open here.
  $effect(() => {
    host.openDiagram =
      controller.status === "ready"
        ? {
            diagramId,
            get documentVersion() {
              return `${session.openCount}.${session.revision}`;
            },
            // Code that is still on its way changes the version once it is there.
            readDocument: () => readOpenDiagram({ waitsForCode: false }),
          }
        : null;
  });

  followShowOnCanvas({
    isReady: () => controller.status === "ready" && documentVersion > 0 && !host.isBehindDocs,
    show: ({ tableId, columnId }) => {
      if (index.get(tableId)?.kind !== "table") {
        return;
      }
      void withCanvasShown(layout, () => {
        locateTable(tableId);
        if (columnId !== null) {
          canvas.callbacks.editColumn(tableId, columnId);
        }
      });
    },
  });

  // The browser's Back can lead to the docs with a dialog open here, which would stay over them.
  $effect(() => {
    if (host.isBehindDocs) {
      untrack(closeDialogs);
    }
  });

  function closeDialogs() {
    isSettingsOpen = false;
    isPreferencesOpen = false;
    isShortcutsSheetOpen = false;
    isAboutDialogOpen = false;
    isCommandPaletteOpen = false;
    isSavedDiagramsDialogOpen = false;
    isMakeCopyOpen = false;
    pendingOpen = null;
    versionDialog = null;
    layout.closeExport();
    layout.closeSaveAs();
    if (layout.isImportDialogOpen) {
      void importFlow.close();
      layout.closeImport();
    }
  }

  let now = $state(new Date());
  /** The top bar's save status (PG-11.3), in the design preview's words. */
  const savedState = $derived(describeSaveStatus(controller.saveStatus, now));

  /**
   * The file this page opens: handed over in this window, or sent by the tab that opened this one
   * in a new window (PG-09.10). A tab reloaded after the transfer finds nobody answering and opens
   * the browser copy or the draft.
   */
  async function openedFile(): Promise<LinkedDiagramFile | null> {
    const transferId = page.url.searchParams.get(transferSearchParameter);
    if (!transferId) {
      return handOff.take(diagramId);
    }
    const file = await receiveTransferredFile(transferId);
    const address = new URL(page.url.href);
    address.searchParams.delete(transferSearchParameter);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
    replaceState(address, page.state);
    return file;
  }

  /** The reading of the link this diagram was opened from, while its log is shown (PG-04.1). */
  let openedLinkReading = $state.raw<ImportReading | null>(null);
  /** The log's dialog is loaded when a link has one, and then stays on the page. */
  let isOpenedLinkLogNeeded = $state(false);

  /** Says once what a link brought: its log when there is one, else the counts (PG-04.1). */
  function reportLinkReading(reading: ImportReading) {
    if (reading.warnings.length + reading.skipped.length > 0) {
      openedLinkReading = reading;
      isOpenedLinkLogNeeded = true;
      return;
    }
    const labels = editorMessages.importDialog;
    toast.success(labels.imported(reading.stats.tables), {
      description: labels.counts(reading.stats),
    });
  }

  onMount(() => {
    const clock = setInterval(() => (now = new Date()), 30_000);
    const opening = openedFile();
    // Server mode's Import SQL start (DM-07.3): taken now, so it opens once, never after a reload.
    const pendingImport = pendingImports.take(diagramId);
    // Back from signing in for Save to account (PG-03.1); the tab's mark counts once.
    const isMoveRequested = canSaveToAccount && takeMoveRequest(diagramId, new URL(page.url.href));
    void session
      .start(appVersion)
      .then(() => opening)
      .then(async (file) => {
        if (file) {
          await controller.openFile(file, { isLinkDraft: file.openedLink !== undefined });
        } else {
          await controller.openSaved(diagramId);
        }
        if (isMoveRequested) {
          // The changes the editor kept before it left for signing in.
          await controller.restoreRecoveryDraft();
        }
        return file?.openedLink ?? null;
      })
      .then(async (openedLink) => {
        const requested = takeRequestedVersionIds();
        if (controller.status === "ready") {
          rememberLastDiagram(diagramId, place);
          await tabLock.start();
          if (tabLock.isEditingHere) {
            // A file just opened has nothing newer on disk, so this speaks for the list's copy.
            void controller.tellWhenFileChanged();
          }
          if (pendingImport) {
            openPendingImport(pendingImport);
          }
          if (openedLink?.reading) {
            reportLinkReading(openedLink.reading);
          }
          if (isMoveRequested) {
            void saveToAccount({ isBackFromSigningIn: true });
          }
        }
        // Not before the tab lock has said whether another tab edits the diagram.
        versionIdToRestore = requested.toRestore;
        // A diagram from a link is new and has no versions: its log or Import dialog opens alone.
        const canCompare = controller.status === "ready" && openedLink === null;
        if (requested.toCompare !== null && canCompare) {
          void compareWithCurrent(requested.toCompare);
        } else {
          isCompareRequested = false;
        }
      });
    return () => clearInterval(clock);
  });

  // The Tables list search runs again when its text or the diagram changes (NV-07).
  $effect(() => {
    void tableSearch.text;
    void index.entries;
    untrack(() => tableSearch.refresh());
  });

  onDestroy(() => {
    isEditorClosed = true;
    thumbnailUploader?.stop();
    versionHistory?.close();
    memoryMonitor.stop();
    tableSearch.stop();
    stopListening();
    tabLock.close();
    controller.stopAutosave();
    dismissFileChangedNotice();
    session.close();
  });

  // A recovery draft shortly after every change (PG-08.3), while this tab edits the diagram.
  $effect(() => {
    if (session.isDirty && tabLock.isEditingHere) {
      // Reading the revision makes every change run this again.
      void session.revision;
      controller.noteChange();
    }
  });

  // Turning Autosave off drops a waiting autosave; the changes wait for Save (PG-17.2).
  $effect(() => {
    if (!isOnServer && !savingPreferences.isAutosaveOn) {
      untrack(() => controller.stopAutosave());
    }
  });

  // Server mode: autosave follows the diagram's setting at once, from Diagram settings or undo
  // (DM-05.6). Reading it here makes every change run this again.
  $effect(() => {
    void session.autosaveSeconds;
    untrack(() => controller.followAutosaveSetting());
  });

  /** A hidden tab may be closed or frozen: write the draft, and save to the server (SV-06.9). */
  function flushDraftWhenHidden() {
    if (document.visibilityState === "hidden") {
      void controller.flushDraft();
      void controller.saveWhenHidden();
    }
  }

  async function restoreRecoveredChanges() {
    await controller.restoreRecoveryDraft();
    if (controller.status === "ready") {
      toast(messages.recovery.restored);
      await tabLock.start();
    }
  }

  /** "Edit here" (PG-08.6): take editing over, then reload what the other tab saved. */
  async function editHere() {
    isTakingOverEditing = true;
    try {
      await tabLock.takeOver();
      if (controller.savedAt) {
        await controller.openSaved(diagramId);
        void controller.tellWhenFileChanged();
      }
    } finally {
      isTakingOverEditing = false;
    }
    toast(messages.tabLock.editingHere);
  }

  // Leaving with unsaved changes (PG-08.4): the browser asks when the tab closes or reloads;
  // moving to another page of the app, such as the list through File > Close or the logo
  // (PG-08.7), opens our own dialog. Leaving destroys this component, which closes the session.
  // In server mode with autosave on (DM-03.6) leaving inside the app saves first and asks nothing,
  // unless that save fails; with autosave off it asks as static mode does.
  let pendingLeaveUrl = $state<URL | null>(null);
  let isLeaveConfirmed = false;
  /** Server mode: the save before leaving runs; another way back waits for it. */
  let isSavingBeforeLeaving = false;

  beforeNavigate((navigation) => {
    // The editor stays open behind the diagram's docs, so nothing is left (DC-01.3).
    const isStayingOpen = !navigation.willUnload && host.keepsEditorOnWayTo(navigation.to);
    if (isLeaveConfirmed || isStayingOpen) {
      return;
    }
    const isInAppNavigation = !navigation.willUnload && navigation.to !== null;
    if (
      isInAppNavigation &&
      controller.savesBeforeLeaving &&
      (controller.hasUnsavedChanges || controller.isSaving)
    ) {
      navigation.cancel();
      if (navigation.to) {
        void saveThenLeave(navigation.to.url);
      }
      return;
    }
    if (!controller.hasUnsavedChanges) {
      // DM-01.6: the last save's thumbnail is rendered before the session closes.
      if (isInAppNavigation && navigation.to && hasThumbnailWork()) {
        navigation.cancel();
        void finishThumbnailThenLeave(navigation.to.url);
      }
      return;
    }
    navigation.cancel();
    if (!navigation.willUnload && navigation.to) {
      pendingLeaveUrl = navigation.to.url;
    }
  });

  /**
   * Server mode with autosave on (DM-03.6): saves, then leaves to `url`. A failed save or a
   * conflict question waiting opens the leave dialog instead (Save, Don't save or Cancel).
   */
  async function saveThenLeave(url: URL) {
    if (isSavingBeforeLeaving) {
      return;
    }
    isSavingBeforeLeaving = true;
    try {
      if (await controller.saveBeforeLeaving()) {
        await finishThumbnail();
        isLeaveConfirmed = true;
        // eslint-disable-next-line svelte/no-navigation-without-resolve -- SvelteKit's own navigation target, already resolved
        await goto(url);
      } else {
        pendingLeaveUrl = url;
      }
    } finally {
      isSavingBeforeLeaving = false;
    }
  }

  /** Nothing unsaved, but a thumbnail waits or renders (DM-01.6): finish it, then leave. */
  async function finishThumbnailThenLeave(url: URL) {
    if (isSavingBeforeLeaving) {
      return;
    }
    isSavingBeforeLeaving = true;
    try {
      await finishThumbnail();
      isLeaveConfirmed = true;
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- SvelteKit's own navigation target, already resolved
      await goto(url);
    } finally {
      isSavingBeforeLeaving = false;
    }
  }

  /** Reload or Save as a copy in the revision conflict question (SV-06.10), one at a time. */
  let isAnsweringConflict = $state(false);

  async function answerConflict(answer: () => Promise<void>) {
    if (isAnsweringConflict) {
      return;
    }
    isAnsweringConflict = true;
    try {
      await answer();
    } finally {
      isAnsweringConflict = false;
    }
  }

  async function leave() {
    const url = pendingLeaveUrl;
    pendingLeaveUrl = null;
    if (url) {
      // The leave dialog's Save (with autosave off) saved just now: its thumbnail first (DM-01.6).
      await finishThumbnail();
      isLeaveConfirmed = true;
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- SvelteKit's own navigation target, already resolved
      await goto(url);
    }
  }

  async function saveAndLeave() {
    await diagramCommands.save();
    if (!controller.hasUnsavedChanges) {
      await leave();
    } else {
      pendingLeaveUrl = null;
    }
  }

  /**
   * Opening another diagram with unsaved changes asks this window or a new window (PG-09.10), as
   * the design preview does; without unsaved changes it opens here at once.
   */
  type PendingOpen = { openHere: () => Promise<unknown>; openInNewWindow: () => void };
  let pendingOpen = $state<PendingOpen | null>(null);

  function whenSaved(openHere: PendingOpen["openHere"], openInNewWindow: () => void) {
    if (!controller.hasUnsavedChanges) {
      void openHere();
      return;
    }
    pendingOpen = { openHere, openInNewWindow };
  }

  /**
   * Opening here after the question: the leave guard does not ask again. A file window closed
   * without a file leaves the diagram here, and leaving later asks again.
   */
  async function openHereAfterAnswer(open: PendingOpen | null) {
    if (!open) {
      return;
    }
    isLeaveConfirmed = true;
    try {
      await open.openHere();
    } finally {
      isLeaveConfirmed = false;
    }
  }

  async function saveAndOpen() {
    const open = pendingOpen;
    pendingOpen = null;
    await diagramCommands.save();
    if (!controller.hasUnsavedChanges) {
      await openHereAfterAnswer(open);
    }
  }

  function discardAndOpen() {
    const open = pendingOpen;
    pendingOpen = null;
    void openHereAfterAnswer(open);
  }

  function openInNewWindow() {
    const open = pendingOpen;
    pendingOpen = null;
    open?.openInNewWindow();
  }

  /**
   * File > Open > This device... (Mod+O): the file picker opens in a click, the menu's without
   * unsaved changes, otherwise the question's button.
   */
  function openFromDevice() {
    whenSaved(
      () => diagramCommands.open(),
      () => void diagramCommands.open({ where: "new_window" }),
    );
  }

  /** File > Open > Browser... (D7): the diagrams saved in this browser, with their linked files. */
  let isSavedDiagramsDialogOpen = $state(false);
  let savedDiagrams = $state<SavedDiagramChoice[]>([]);

  /** The diagrams saved in this browser, each with its linked folder and file name. */
  async function savedDiagramChoices(): Promise<SavedDiagramChoice[]> {
    const [summaries, links] = await Promise.all([
      storage.diagrams.list(),
      storage.fileLinks.list().catch(() => []),
    ]);
    const linkedFileNames = new Map(
      links.map((link) => [
        link.diagramId,
        linkedFilePath({ folderName: link.folderHandle?.name ?? null, fileName: link.fileName }),
      ]),
    );
    return summaries.map((summary) => ({
      ...summary,
      linkedFileName: linkedFileNames.get(summary.id) ?? null,
    }));
  }

  async function openFromBrowser() {
    try {
      savedDiagrams = await savedDiagramChoices();
      isSavedDiagramsDialogOpen = true;
    } catch (error) {
      toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
    }
  }

  /** File > Switch diagram and the palette's Diagrams (NV-08); leaving asks in `beforeNavigate`. */
  const diagramSwitch: DiagramSwitch = {
    readOthers: async () => otherDiagrams(await storage.diagrams.list(), diagramId, new Date()),
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    open: (otherDiagramId) => void goto(place.diagramPath(otherDiagramId)),
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
    openList: () => void goto(place.listPath),
  };

  /** File > Make a copy (DM-04.1, DM-04.2): a new diagram or another saved one. */
  let isMakeCopyOpen = $state(false);
  let copyTargets = $state<SavedDiagramChoice[]>([]);

  async function openMakeCopy() {
    // A list that cannot be read still offers a new diagram.
    copyTargets = await savedDiagramChoices().catch(() => []);
    isMakeCopyOpen = true;
  }

  function openSavedDiagram(savedDiagramId: string) {
    isSavedDiagramsDialogOpen = false;
    const diagramPath = place.diagramPath(savedDiagramId);
    whenSaved(
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
      () => goto(diagramPath),
      () => void window.open(diagramPath, "_blank"),
    );
  }

  /**
   * A file dropped on the open editor goes to the import dialog, read at once (IM-01.2, D15); with
   * Shift held it opens in a new tab (PG-09.10).
   */
  function importDroppedFile(file: OpenedFile | null, { isShiftHeld }: { isShiftHeld: boolean }) {
    if (!file || layout.isPresenting) {
      return;
    }
    if (isShiftHeld) {
      void openFileInEditor(file, {
        handOff,
        startSession: startShortSession,
        place,
        where: "new_window",
      });
      return;
    }
    if (!isEditable()) {
      toast.error(editorMessages.importDialog.readOnlyDiagram);
      return;
    }
    const pauseReason = schemaPause();
    if (pauseReason !== null) {
      toast(pauseReason);
      return;
    }
    layout.openImport();
    void importFlow.readFileBytes(file.name, file.bytes);
  }

  /**
   * Opens the Import dialog the launchpad asked for (DM-07.3), with the dropped SQL file read into
   * it (DM-07.5), or on a link's GitHub repository to pick a file from (PG-04.2), once the diagram
   * is open and editable here.
   */
  function openPendingImport(pendingImport: PendingImport) {
    if (!isEditable()) {
      return;
    }
    layout.openImport();
    if (pendingImport.file) {
      void importFlow.readFileBytes(pendingImport.file.name, pendingImport.file.bytes);
    } else if (pendingImport.githubAddress !== undefined) {
      void importFlow.openGithubAddress(pendingImport.githubAddress);
    }
  }

  /** Brings a table into view and selects it (the Issues panel's "Show on canvas"). */
  function locateTable(tableId: string) {
    selection.select(tableId);
    const entry = index.get(tableId);
    if (entry) {
      viewport.centerOn(entry);
    }
  }

  /** The view commands whose keys still work while presenting (CV-20.2). */
  const presentingCommandIds = ["view.zoomIn", "view.zoomOut", "view.fitToView"] as const;

  /**
   * While presenting the diagram is read-only, as in the design preview: Escape stops,
   * Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo drawings, the zoom and fit keys still work,
   * and every other editor shortcut does nothing (Ctrl/Cmd+C and Ctrl/Cmd+F keep the browser's).
   */
  function handlePresentationShortcut(event: KeyboardEvent) {
    const hasModifier = event.metaKey || event.ctrlKey;
    if (event.key === "Escape") {
      event.preventDefault();
      layout.stopPresenting();
      return;
    }
    if (hasModifier && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) {
        layout.presentation.redo();
      } else {
        layout.presentation.undo();
      }
      return;
    }
    for (const commandId of presentingCommandIds) {
      const command = commands.find(commandId);
      const shortcuts = [command?.shortcut, ...(command?.extraShortcuts ?? [])];
      if (shortcuts.some((shortcut) => shortcut && matchesShortcut(event, shortcut))) {
        event.preventDefault();
        commands.run(commandId);
        return;
      }
    }
    if (hasModifier && !["c", "f"].includes(event.key.toLowerCase())) {
      event.preventDefault();
    }
  }

  // Editor shortcuts come from the CommandRegistry (02-feature-inventory.md section 11). Delete
  // and Backspace on a focused button in a panel do not delete the selected table. While
  // presenting, only the presentation keys work (CV-20.1, CV-20.2), as in the design preview.
  function handleShortcut(event: KeyboardEvent) {
    // Compare mode and the docs have their own keys, and nothing behind them changes (VH-05.4).
    if (comparedVersion !== null || host.isBehindDocs || isUsedByCodeEditor(event)) {
      return;
    }
    if (layout.isPresenting) {
      handlePresentationShortcut(event);
      return;
    }
    // Ctrl/Cmd+K opens the command palette (NV-03.1), also while typing, as in the preview.
    const hasModifier = event.metaKey || event.ctrlKey;
    if (
      hasModifier &&
      !event.shiftKey &&
      event.key.toLowerCase() === "k" &&
      !isInMenuOrDialog(event.target)
    ) {
      event.preventDefault();
      isCommandPaletteOpen = true;
      return;
    }
    const isDeleteKey = event.key === "Delete" || event.key === "Backspace";
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (
      isDeleteKey &&
      target?.closest("button, [role=button]") &&
      !target.closest(".svelte-flow")
    ) {
      return;
    }
    commands.runShortcut(event);
  }

  // Ctrl/Cmd+V on the canvas (SE-03.3): the browser's paste event carries the clipboard's text
  // without asking for permission. Our own copy pastes exactly; fields keep their own paste.
  function handlePaste(event: ClipboardEvent) {
    if (
      comparedVersion !== null ||
      host.isBehindDocs ||
      isTyping(event.target) ||
      isInMenuOrDialog(event.target) ||
      !isEditable()
    ) {
      return;
    }
    event.preventDefault();
    void clipboard.pasteText(event.clipboardData?.getData("text/plain") ?? "");
  }
</script>

<svelte:head>
  {#if !host.isBehindDocs}
    <title>{diagramName} | {messages.appName}</title>
  {/if}
</svelte:head>

<svelte:window
  onkeydown={handleShortcut}
  onpaste={handlePaste}
  onpagehide={() => void controller.flushDraft()}
/>
<svelte:document onvisibilitychange={flushDraftWhenHidden} />

<FileDropTarget
  onFile={importDroppedFile}
  dropMessage={editorMessages.importDialog.dropToImport}
  isIgnored={comparedVersion !== null || host.isBehindDocs}
/>

<!-- Before the editor on the page, so what looks for the canvas finds this one first. -->
{#if comparedVersion}
  <comparedVersion.CompareMode
    class="fixed inset-0 z-50"
    versions={versionsToCompare}
    startSides={{
      base: { kind: "version", versionId: comparedVersion.summary.id },
      other: { kind: "current" },
    }}
    readSide={comparedVersion.readSide}
    onCurrentCompared={(isCompared) => (isCurrentCompared = isCompared)}
    onExit={() => void exitCompare()}
  />
{/if}

{#if controller.status !== "ready"}
  <!-- Two compared versions stay in front of it. -->
  <div class="contents" inert={comparedVersion !== null}>
    <EditorStatePage problem={openingProblem}>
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
    </EditorStatePage>
  </div>
{:else}
  <!-- Svelte Flow sets its nodes visible itself, so only `inert` keeps them out of reach. -->
  <div
    class="flex h-dvh flex-col overflow-hidden {comparedVersion ? 'invisible' : ''}"
    inert={comparedVersion !== null}
  >
    {#if !layout.isPresenting}
      <EditorTopBar
        {diagramName}
        {savedState}
        linkedFile={controller.linkedFile}
        saveStatusHint={controller.isWaitingForFilePermission
          ? messages.saveStatus.clickToAllowFile
          : undefined}
        saveProblem={controller.saveStatus.kind === "not_saved"
          ? controller.saveStatus.reason
          : undefined}
        onSaveStatusClick={() => void diagramCommands.save()}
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
            <SaveToAccountButton
              isBusy={accountMove !== null}
              isDisabled={!diagramCommands.canSave()}
              onclick={() => void saveToAccount()}
            />
          {/if}
          <button
            type="button"
            class="mr-1 hidden items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none md:flex"
            title={editorMessages.presentation.presentHint}
            onclick={() => commands.run("view.present")}
          >
            <PresentationIcon aria-hidden="true" class="size-3.5" />{editorMessages.presentation
              .present}
          </button>
          {#if access && loadShareControls}
            {#await loadShareControls() then { ShareMenu }}<ShareMenu
                {access}
                {diagramName}
              />{/await}
          {/if}
          {#if place.kind === "browser" && session.documentId !== null}
            {#await loadSnapshotShare() then SnapshotShare}<SnapshotShare
                bind:this={snapshotShare}
                readDocument={() => session.serialize({ markSaved: false })}
                saveToFile={openSaveToFile}
              />{/await}
          {/if}
        {/snippet}
      </EditorTopBar>
    {/if}

    {#if controller.recoveryDraft && !layout.isPresenting}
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

    {#if readOnlyFileWarning !== null && !layout.isPresenting}
      <aside
        aria-label={messages.newerFile.label}
        class="flex flex-wrap items-center gap-3 border-b bg-warning/10 px-3 py-1.5 text-sm"
        data-testid="newer-file-banner"
      >
        <span>{readOnlyFileWarning}</span>
      </aside>
    {/if}

    {#if !tabLock.isEditingHere && !layout.isPresenting}
      <aside
        aria-label={messages.tabLock.label}
        class="flex flex-wrap items-center gap-3 border-b bg-warning/10 px-3 py-1.5 text-sm"
        data-testid="read-only-banner"
      >
        <span>{messages.tabLock.message}</span>
        <Button size="sm" onclick={editHere}>{messages.tabLock.editHere}</Button>
      </aside>
    {/if}

    <div class="relative flex min-h-0 flex-1">
      {#if layout.isLeftPanelOpen && !layout.isPresenting}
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
        <CodeSplit {layout} editorSide={viewPreferences.codeEditorSide}>
          {#snippet codePane(divider: Snippet)}
            <CodePane
              {divider}
              editorSide={viewPreferences.codeEditorSide}
              code={codePaneState}
              jump={codeJump}
              actions={codeActions}
              {documentVersion}
              isReadOnly={!isEditable()}
              isResting={host.isBehindDocs}
              onCollapse={() => layout.setView("canvas")}
            />
          {/snippet}
          {#snippet canvas()}
            <DiagramCanvas
              {session}
              {index}
              {renderCache}
              {documentVersion}
              isOptimizedViewOn={viewPreferences.isOptimizedViewOn}
            />
          {/snippet}
        </CodeSplit>
      </main>

      {#if layout.isRightPanelOpen && !layout.isPresenting}
        <RightPanel issueCount={issues.length}>
          {#snippet issuesTab()}
            <IssuesPanel {issues} onLocateTable={locateTable} />
          {/snippet}
          {#snippet historyTab()}
            {#await loadHistoryPanel() then { default: HistoryPanel }}
              <HistoryPanel
                versions={versionHistory?.versions}
                isLoading={versionHistory?.isLoading ?? true}
                problem={versionHistory?.problem}
                readOnlyReason={versionsReadOnlyReason()}
                onTag={() => openVersionDialog({ kind: "tag" })}
                onOpenPreview={(version) =>
                  openVersionPage(place.versionPath(diagramId, version.id))}
                newerVersionIds={versionHistory?.newerVersionIds}
                onRestore={(version) => openVersionDialog({ kind: "restore", version })}
                onCompare={(version) => void compareWithCurrent(version.id)}
                onDelete={(version) => openVersionDialog({ kind: "delete", version })}
              />
            {/await}
          {/snippet}
        </RightPanel>
      {/if}
    </div>

    {#snippet memorySummary()}
      <MemorySummary snapshot={memoryMonitor.snapshot} {passedLimits} />
    {/snippet}
    {#if !layout.isPresenting}
      <EditorStatusBar
        dialect={messages.dialectNames[controller.dialect as Dialect] ?? controller.dialect}
        tableCount={session.counts.tables}
        columnCount={session.counts.columns}
        relationshipCount={session.counts.relationships}
        warningCount={issues.length}
        memorySummary={layout.isMemoryPanelShown ? memorySummary : undefined}
      >
        {#snippet dialectControl()}
          {#if dialectActions.canChangeDialect}
            <DialectMenu
              dialect={controller.dialect}
              dialects={switchableDialects}
              isDisabled={!isSchemaEditable()}
              onChangeDialect={(dialect) => void dialectActions.changeDialect(dialect)}
            />
          {:else}
            <span class="rounded border px-1.5 text-foreground">
              {messages.dialectNames[controller.dialect as Dialect] ?? controller.dialect}
            </span>
          {/if}
        {/snippet}
      </EditorStatusBar>
    {/if}

    <DiagramSettingsDialog
      {controller}
      {isOnServer}
      {access}
      codeRelationshipsProblem={schemaPause()}
      isOpen={isSettingsOpen}
      onClose={() => (isSettingsOpen = false)}
    />
    {#if access?.hasOpenedDialog && loadManageAccessDialog}
      {#await loadManageAccessDialog() then { default: ManageAccessDialog }}
        <ManageAccessDialog {access} />
      {/await}
    {/if}
    <ShortcutsSheet
      isOpen={isShortcutsSheetOpen}
      onOpenChange={(isOpen) => (isShortcutsSheetOpen = isOpen)}
      hasSaveAs={!isOnServer}
    />
    <AboutDialog
      isOpen={isAboutDialogOpen}
      onOpenChange={(isOpen) => (isAboutDialogOpen = isOpen)}
    />
    <ExportDialog
      source={exportSource}
      {diagramName}
      tableTotal={session.counts.tables}
      groups={exportGroups}
      selectedTableIds={exportSelectedTableIds}
      formatId={layout.exportFormat}
      onChooseFormat={(formatId) => layout.chooseExportFormat(formatId)}
      isOpen={layout.isExportDialogOpen}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          layout.closeExport();
        }
      }}
    />
    <ImportDialog
      flow={importFlow}
      diagramDialect={controller.dialect as Dialect}
      dialects={["mysql", "mariadb", "postgresql", "sqlite", "sqlserver"]}
      isOpen={layout.isImportDialogOpen}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          void importFlow.close();
          layout.closeImport();
        }
      }}
    />
    <CommandPalette
      isOpen={isCommandPaletteOpen}
      onOpenChange={(isOpen) => (isCommandPaletteOpen = isOpen)}
      actions={paletteActions}
      tables={paletteTables}
      findColumns={findPaletteColumns}
      {diagramSwitch}
      onGoToTable={(tableId) => {
        canvas.callbacks.revealTableInList(tableId);
        locateTable(tableId);
      }}
      onGoToColumn={(tableId, columnId) => {
        locateTable(tableId);
        canvas.callbacks.editColumn(tableId, columnId);
      }}
    />
    <RevisionConflictDialog
      isOpen={controller.isConflictDialogOpen}
      isBusy={isAnsweringConflict}
      onReload={() => void answerConflict(diagramCommands.reloadStoredVersion)}
      onSaveAsCopy={() => void answerConflict(diagramCommands.saveConflictAsCopy)}
      onClose={() => diagramCommands.closeConflictQuestion()}
    />
    <FileChangedDialog
      isOpen={controller.fileChangedQuestion !== null}
      fileName={controller.fileChangedQuestion?.fileName ?? ""}
      onOverwrite={() => void diagramCommands.overwriteChangedFile()}
      onOpenFileVersion={() => void diagramCommands.openFileVersion()}
      onCancel={() => diagramCommands.cancelFileChanged()}
    />
    <!-- Static mode's save places (D2 of the server-saving plan): the server build has none. -->
    {#if !isOnServer}
      <SaveAsDialog
        isOpen={layout.isSaveAsDialogOpen}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            layout.closeSaveAs();
          }
        }}
        {diagramName}
        places={savePlacesFor(storage.files.canChooseFolders)}
        lastPlace={savingPreferences.lastSavePlace}
        onSave={(choice) => void diagramCommands.saveAs(choice)}
      />
      <ReplaceFileDialog
        isOpen={controller.replaceQuestion !== null}
        fileName={controller.replaceQuestion?.fileName ?? ""}
        folderName={controller.replaceQuestion?.folderName ?? ""}
        onReplace={() => void diagramCommands.replaceFile()}
        onCancel={() => diagramCommands.cancelReplace()}
      />
      <FirstVisitDialog
        isOpen={isFirstVisitOpen &&
          comparedVersion === null &&
          !isCompareRequested &&
          !host.isBehindDocs}
        canWriteFiles={storage.files.canChooseFolders}
        onAnswer={(answer) => {
          savingPreferences.answerFirstVisit(answer);
          isFirstVisitOpen = false;
        }}
      />
    {/if}
    <!-- The server build's Preferences shows only the View section (CV-25.1, D2). -->
    <PreferencesDialog
      isOpen={isPreferencesOpen}
      onOpenChange={(isOpen) => (isPreferencesOpen = isOpen)}
      preferences={savingPreferences}
      canWriteFiles={storage.files.canChooseFolders}
      {viewPreferences}
      isSavingShown={!isOnServer}
    />
    <SavedDiagramsDialog
      isOpen={isSavedDiagramsDialogOpen}
      onOpenChange={(isOpen) => (isSavedDiagramsDialogOpen = isOpen)}
      diagrams={savedDiagrams}
      {now}
      currentDiagramId={diagramId}
      onOpen={openSavedDiagram}
      {isOnServer}
    />
    <MakeCopyDialog
      isOpen={isMakeCopyOpen}
      onOpenChange={(isOpen) => (isMakeCopyOpen = isOpen)}
      {diagramName}
      diagrams={copyTargets}
      currentDiagramId={diagramId}
      onMakeCopy={(choice) => {
        isMakeCopyOpen = false;
        void diagramCommands.makeCopyAs(choice);
      }}
    />
    <OpenWithUnsavedChangesDialog
      isOpen={pendingOpen !== null}
      {diagramName}
      canSave={diagramCommands.canSave()}
      onCancel={() => (pendingOpen = null)}
      onOpenInNewWindow={openInNewWindow}
      onDiscardAndOpen={discardAndOpen}
      onSaveAndOpen={() => void saveAndOpen()}
    />
    <LeaveWithoutSavingDialog
      isOpen={pendingLeaveUrl !== null}
      {diagramName}
      canSave={diagramCommands.canSave()}
      onStay={() => (pendingLeaveUrl = null)}
      onLeave={leave}
      onSaveAndLeave={saveAndLeave}
      {isOnServer}
    />

    <p class="sr-only" aria-live="polite">{announcer.message}</p>
  </div>
{/if}

{#if accountMove && SaveToAccount}
  <SaveToAccount
    {diagramId}
    {controller}
    isBackFromSigningIn={accountMove.isBackFromSigningIn}
    leaveTo={(address) => {
      isLeaveConfirmed = true;
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by save-to-account.svelte
      return goto(address);
    }}
    onStay={() => (accountMove = null)}
  />
{/if}

{#if isOpenedLinkLogNeeded}
  {#await loadOpenedLinkLog() then { default: OpenedLinkLog }}
    <OpenedLinkLog
      reading={isFirstVisitOpen || comparedVersion !== null || isCompareRequested
        ? null
        : openedLinkReading}
      onClose={() => (openedLinkReading = null)}
    />
  {/await}
{/if}

<!-- Outside the editor's own block, so Tag a version keeps its name and note while a question it
     led to opens the saved diagram or the file's version again (VH-01.2). -->
{#if areVersionDialogsNeeded}
  {#await loadVersionDialogs() then { default: VersionDialogs }}
    <VersionDialogs
      openDialog={controller.status === "ready" || controller.status === "loading"
        ? versionDialog
        : null}
      onClose={() => (versionDialog = null)}
      onTag={tagVersion}
      onRestore={restoreVersion}
      onDelete={deleteVersion}
      newerVersionIds={versionHistory?.newerVersionIds}
    />
  {/await}
{/if}
