// The editor's commands for a real diagram (11-ui-architecture.md, Commands, menus and shortcuts):
// what the menu bar, the canvas controls and the keyboard run. Actions the editor does not have
// yet are not registered, so they do not show in the menus.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";
import { tick } from "svelte";

import { docsUrl } from "#lib/app-info.ts";
import { snapStep } from "#lib/features/canvas/canvas-geometry.ts";
import type { CanvasState } from "#lib/features/canvas/canvas-state.svelte.ts";
import type { DiagramCommands } from "#lib/features/diagrams/diagram-commands.ts";
import { focusCanvasRegionFromInside } from "#lib/features/shell/focus-outside-region.ts";
import { focusNextRegion } from "#lib/features/shell/region-cycle.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";
import type { ViewportState } from "#lib/state/viewport-state.svelte.ts";

import type { ClipboardActions } from "./clipboard-actions.svelte.ts";
import type { ColumnActions } from "./column-actions.svelte.ts";
import type { NoteAndGroupActions } from "./note-and-group-actions.ts";
import type { CommandId, EditorCommand } from "./command-registry.ts";
import type { IndexActions } from "./index-actions.svelte.ts";
import type { RelationshipActions } from "./relationship-actions.svelte.ts";
import type { TableActions } from "./table-actions.svelte.ts";

type Dependencies = {
  diagramCommands: DiagramCommands;
  actions: TableActions;
  columnActions: ColumnActions;
  relationshipActions: RelationshipActions;
  indexActions: IndexActions;
  clipboard: ClipboardActions;
  notesAndGroups: NoteAndGroupActions;
  /** Adds a note, selects it and opens it for writing (SN-01, the design preview's). */
  addNoteForWriting: (position: { x: number; y: number }) => void;
  /** The two tables a line joins, for zooming to a selected line (SE-08.2). */
  lineTableIds: (relationshipId: string) => string[];
  /**
   * Goes back to the diagram list the way the top bar logo does, so the leave guard asks first
   * when there are unsaved changes (PG-08.7).
   */
  closeDiagram: () => void;
  /**
   * File > New (NV-05.1, D4 of the menu bar plan): the diagram list with the New diagram dialog
   * open, reached like `closeDiagram`, so the leave guard asks first.
   */
  startNewDiagram: () => void;
  /** Opens the keyboard shortcuts sheet (NV-11.1). */
  openShortcutsSheet: () => void;
  /** Opens the About dialog (PG-10.3). */
  openAboutDialog: () => void;
  /** Opens the Preferences dialog (PG-11.4, D6 of the saving plan). */
  openPreferences: () => void;
  /**
   * File > Open > This device... (PG-09.10): the file picker, or first the this window or new
   * window question when there are unsaved changes.
   */
  openFromDevice: () => void;
  /** File > Open > Browser... (PG-09.10, D7 of the saving plan): the saved diagrams dialog. */
  openFromBrowser: () => void;
  /** File > Tag a version (VH-01.1): opens its dialog. */
  tagVersion: () => void;
  /** File > Autosave (PG-17.2): whether it is on, and switching it, remembered in this browser. */
  autosave: { isOn: () => boolean; toggle: () => void };
  /** Shows or hides comments on the canvas, resizing the tables (CO-12.3). */
  setCommentsShown: (isShown: boolean) => void;
  canvas: CanvasState;
  index: DiagramIndex;
  layout: LayoutState;
  selection: SelectionState;
  viewport: ViewportState;
  isEditable: () => boolean;
  /**
   * Server mode (D2 of the server-saving plan): the server is the only save place, so the
   * commands that choose or name another place are not registered, and File > Open's diagram list
   * says This server. False when not given.
   */
  isServerMode?: boolean;
};

/**
 * Commands static mode has and server mode does not register (D2 and D5 of the server-saving
 * plan): Save as and its shortcut, the File menu's autosave switch (server mode's is in Diagram
 * settings) and the linked-file items. Preferences is in both: server mode's shows only its View
 * section (CV-25.1, D2 of the canvas-lines-and-detail plan).
 */
export const staticModeOnlyCommandIds: ReadonlySet<CommandId> = new Set<CommandId>([
  "file.linkedFile",
  "file.saveAs",
  "file.autosave",
  "file.unlinkFile",
]);

/**
 * What zoom to selection frames (SE-08.2): the selected tables, or a selected line's two tables.
 */
function selectionZoomIds(
  selection: SelectionState,
  lineTableIds: (relationshipId: string) => string[],
): string[] {
  if (selection.selectedIds.length > 0) {
    return [...selection.selectedIds];
  }
  const relationshipId = selection.selectedRelationshipId;
  return relationshipId ? lineTableIds(relationshipId) : [];
}

/** Whether the browser can put the editor in fullscreen (CV-15.2 hides the action otherwise). */
function canGoFullscreen(): boolean {
  return typeof document !== "undefined" && document.fullscreenEnabled === true;
}

function toggleFullscreen(): void {
  if (document.fullscreenElement) {
    void document.exitFullscreen();
  } else {
    void document.documentElement.requestFullscreen();
  }
}

export function createEditorCommands(dependencies: Dependencies): EditorCommand[] {
  const {
    diagramCommands,
    actions,
    columnActions,
    relationshipActions,
    indexActions,
    clipboard,
    notesAndGroups,
    addNoteForWriting,
    lineTableIds,
    setCommentsShown,
    openShortcutsSheet,
    openAboutDialog,
    openPreferences,
    openFromDevice,
    openFromBrowser,
    tagVersion,
    autosave,
    closeDiagram,
    startNewDiagram,
    canvas,
    index,
    layout,
    selection,
    viewport,
    isEditable,
  } = dependencies;
  const isServerMode = dependencies.isServerMode ?? false;
  const labels = messages.menus;
  const selectedTableIds = () =>
    selection.selectedIds.filter((id) => index.get(id)?.kind === "table");
  /** The one selected group or note, which is always selected alone (the design preview's). */
  const selectedOnly = (kind: "group" | "note") => {
    const [onlyId] = selection.selectedIds;
    const entry = onlyId && selection.selectedIds.length === 1 ? index.get(onlyId) : undefined;
    return entry?.kind === kind ? entry : undefined;
  };
  const hasCopyableSelection = () => clipboard.copiedIds().length > 0;
  async function groupSelectedTables(): Promise<void> {
    const groupId = await notesAndGroups.groupTables(selectedTableIds());
    if (groupId) {
      selection.select(groupId);
    }
  }
  const history = diagramCommands.history;

  const commands: EditorCommand[] = [
    {
      // First in File, with the preview's label and shortcut (NV-05.1).
      id: "file.new",
      label: labels.newDiagram,
      shortcut: "Mod+Alt+N",
      run: startNewDiagram,
    },
    {
      // The File menu's heading on a linked diagram, as on the preview (PG-09.8).
      id: "file.linkedFile",
      get label() {
        return labels.linkedFile(diagramCommands.linkedFilePath() ?? "");
      },
      isAvailable: () => diagramCommands.isLinked(),
    },
    {
      id: "file.open",
      label: labels.openFromDevice,
      shortcut: "Mod+O",
      worksWhileTyping: true,
      run: openFromDevice,
    },
    {
      id: "file.openFromBrowser",
      label: isServerMode ? labels.openFromServer : labels.openFromBrowser,
      run: openFromBrowser,
    },
    {
      id: "file.import",
      label: labels.import,
      shortcut: "Mod+I",
      // As on the preview: Mod+I opens it while a field has focus too (not in a menu or dialog).
      worksWhileTyping: true,
      isAvailable: isEditable,
      run: () => layout.openImport(),
    },
    {
      id: "file.export",
      label: labels.export,
      shortcut: "Mod+E",
      // As on the preview: Mod+E opens it while a field has focus too (not in a menu or dialog).
      worksWhileTyping: true,
      run: () => layout.openExport(),
    },
    {
      id: "file.save",
      label: labels.save,
      shortcut: "Mod+S",
      worksWhileTyping: true,
      isAvailable: () => diagramCommands.canSave(),
      run: () => void diagramCommands.save(),
    },
    {
      id: "file.saveAs",
      label: labels.saveAs,
      shortcut: "Mod+Shift+S",
      worksWhileTyping: true,
      isAvailable: () => diagramCommands.canSave(),
      run: () => diagramCommands.openSaveAs(),
    },
    {
      id: "file.autosave",
      label: labels.autosave,
      isChecked: () => autosave.isOn(),
      run: () => autosave.toggle(),
    },
    {
      id: "file.unlinkFile",
      label: labels.unlinkFile,
      isAvailable: () => diagramCommands.isLinked() && diagramCommands.canSave(),
      run: () => void diagramCommands.unlinkFile(),
    },
    {
      id: "file.makeCopy",
      label: labels.makeCopy,
      isAvailable: () => diagramCommands.canMakeCopy(),
      run: () => diagramCommands.makeCopy(),
    },
    {
      id: "file.tagVersion",
      label: editorMessages.versionHistory.tagVersion,
      isAvailable: () => diagramCommands.canSave(),
      run: tagVersion,
    },
    {
      // Opens the right panel at History (NV-04.2).
      id: "file.versionHistory",
      label: labels.versionHistory,
      run: () => layout.showRightPanelTab("history"),
    },
    {
      id: "file.settings",
      label: labels.diagramSettings,
      shortcut: "Mod+,",
      worksWhileTyping: true,
      isAvailable: () => diagramCommands.canSave(),
      run: () => diagramCommands.openSettings(),
    },
    {
      id: "file.preferences",
      label: labels.preferences,
      run: openPreferences,
    },
    {
      // No shortcut: Ctrl/Cmd+W closes the browser tab.
      id: "file.close",
      label: labels.close,
      run: closeDiagram,
    },
    {
      // Named by what it undoes, in the design preview's words (SE-04.3).
      id: "edit.undo",
      get label() {
        const undoLabel = history?.undoLabel();
        return undoLabel ? `${labels.undo} ${undoLabel}` : labels.undo;
      },
      shortcut: "Mod+Z",
      // Available while an edit is on its way too, so Ctrl/Cmd+Z right after it undoes it.
      isAvailable: () => (history?.canUndo() ?? false) || (history?.hasPendingEdits() ?? false),
      run: () => void history?.undo(),
    },
    {
      id: "edit.redo",
      get label() {
        const redoLabel = history?.redoLabel();
        return redoLabel ? `${labels.redo} ${redoLabel}` : labels.redo;
      },
      shortcut: "Mod+Shift+Z",
      extraShortcuts: ["Mod+Y"],
      isAvailable: () => history?.canRedo() ?? false,
      run: () => void history?.redo(),
    },
    {
      id: "edit.addTable",
      label: labels.addTable,
      shortcut: "T",
      isAvailable: isEditable,
      // In the middle of the view, as the design preview adds it (TB-01.1, owner 2026-12-02).
      run: () => {
        const center = viewport.viewCenter();
        void actions.addTableAt({
          x: layout.snap(center.x - 120),
          y: layout.snap(center.y - 60),
        });
      },
    },
    {
      // A note in the middle of the view, as the design preview adds it (CV-11.1).
      id: "edit.addNote",
      label: labels.addNote,
      shortcut: "N",
      isAvailable: isEditable,
      run: () => {
        const center = viewport.viewCenter();
        addNoteForWriting({
          x: layout.snap(center.x - 100),
          y: layout.snap(center.y - 60),
        });
      },
    },
    {
      // The new group is selected, as in the design preview (GR-01.2, GR-07.1).
      id: "edit.group",
      label: labels.group,
      shortcut: "Mod+G",
      isAvailable: isEditable,
      // The menu item waits for a table, as the preview's; Ctrl/Cmd+G with none still says why.
      isEnabledInMenus: () => selectedTableIds().length > 0,
      run: () => void groupSelectedTables(),
    },
    {
      // Works while typing, so a column is added from any field (CO-01); a column row adds
      // its own below itself and stops the key there.
      id: "edit.addColumn",
      label: labels.addColumn,
      shortcut: "Mod+Enter",
      worksWhileTyping: true,
      isAvailable: () => isEditable() && columnActions.targetTableId() !== null,
      run: () => void columnActions.addColumnToTargetTable(),
    },
    {
      // Opens the Add index row in the selected table, or the one edited last (IX-04.1); works
      // while typing, like Add column.
      id: "edit.addIndex",
      label: labels.addIndex,
      shortcut: "Mod+'",
      worksWhileTyping: true,
      isAvailable: () => isEditable() && indexActions.targetTableId() !== null,
      run: () => {
        layout.showLeftPanelTab("tables");
        indexActions.openDraftInTargetTable();
      },
    },
    {
      id: "edit.cut",
      label: labels.cut,
      shortcut: "Mod+X",
      isAvailable: () => isEditable() && hasCopyableSelection(),
      run: () => void clipboard.cut(),
    },
    {
      id: "edit.copy",
      label: labels.copy,
      shortcut: "Mod+C",
      isAvailable: hasCopyableSelection,
      run: () => void clipboard.copy(),
    },
    {
      // Ctrl/Cmd+V reaches the editor as the browser's paste event (SE-03.3); the menus paste
      // the last copy.
      id: "edit.paste",
      label: labels.paste,
      shortcut: "Mod+V",
      isBrowserClipboardKey: true,
      isAvailable: () => isEditable() && clipboard.lastCopy !== null,
      run: () => void clipboard.pasteLastCopy(),
    },
    {
      id: "edit.duplicate",
      label: labels.duplicate,
      shortcut: "Mod+D",
      isAvailable: () => isEditable() && hasCopyableSelection(),
      run: () => void clipboard.duplicate(),
    },
    {
      id: "edit.selectAll",
      label: labels.selectAll,
      shortcut: "Mod+A",
      isAvailable: () => index.tables.length > 0,
      run: () => selection.selectMany(index.tables.map((entry) => entry.id)),
    },
    {
      id: "edit.search",
      label: labels.search,
      shortcut: "Mod+F",
      worksWhileTyping: true,
      run: () => layout.focusTableSearch(),
    },
    {
      id: "edit.delete",
      label: labels.delete,
      shortcut: "Delete",
      extraShortcuts: ["Backspace"],
      isAvailable: () =>
        isEditable() &&
        (selection.selectedIds.length > 0 || selection.selectedRelationshipId !== null),
      // A group is deleted keeping its tables, as in the design preview (GR-05.1).
      run: () => {
        const relationshipId = selection.selectedRelationshipId;
        const group = selectedOnly("group");
        const note = selectedOnly("note");
        if (relationshipId) {
          void relationshipActions.deleteRelationship(relationshipId);
        } else if (group) {
          void notesAndGroups.deleteGroup(group.id);
        } else if (note) {
          void notesAndGroups.deleteNotes([note.id]);
        } else {
          void actions.deleteTables(selectedTableIds());
        }
        selection.clear();
      },
    },
    {
      // A selected group's name opens on the canvas, a table's in the Tables list (GR-09.2).
      id: "edit.rename",
      label: messages.tableEditing.rename,
      shortcut: "F2",
      isAvailable: () =>
        isEditable() && (selectedTableIds().length === 1 || selectedOnly("group") !== undefined),
      run: () => {
        const group = selectedOnly("group");
        if (group) {
          canvas.groupToRename = group.id;
        } else {
          actions.tableNameToFocus = selectedTableIds()[0]!;
        }
      },
    },
    {
      id: "view.zoomIn",
      label: messages.zoomIn,
      shortcut: "=",
      extraShortcuts: ["+"],
      run: () => viewport.zoomIn(),
    },
    { id: "view.zoomOut", label: messages.zoomOut, shortcut: "-", run: () => viewport.zoomOut() },
    {
      id: "view.resetZoom",
      label: messages.resetZoom,
      shortcut: "Mod+0",
      run: () => viewport.zoomTo(1),
    },
    {
      id: "view.fitToView",
      label: messages.fitToView,
      shortcut: "Shift+1",
      run: () => viewport.fitTo(index.bounds()),
    },
    {
      // Presentation mode (CV-20.1): the canvas alone with the selection cleared; once the
      // panels are gone the diagram is fitted to the bigger view, as in the design preview. The
      // canvas learns its new size from a resize observer, which runs after the next frame's
      // callbacks, so the fit waits for the frame after that.
      id: "view.present",
      label: editorMessages.presentation.present,
      isAvailable: () => !layout.isPresenting,
      run: () => {
        selection.clear();
        layout.isPresenting = true;
        void tick().then(() =>
          requestAnimationFrame(() => requestAnimationFrame(() => viewport.fitTo(index.bounds()))),
        );
      },
    },
    {
      id: "view.zoomToSelection",
      label: messages.zoomToSelection,
      shortcut: "Shift+2",
      // The menu item waits for a selection; Shift+2 and the zoom menu with none still say why.
      isEnabledInMenus: () => selectionZoomIds(selection, lineTableIds).length > 0,
      run: () => {
        const bounds = index.boundsOf(selectionZoomIds(selection, lineTableIds));
        if (bounds) {
          viewport.fitTo(bounds);
        } else {
          toast(messages.selectSomethingToZoom);
        }
      },
    },
    {
      id: "view.snapToGrid",
      get label() {
        return layout.isSnapToGridOn ? labels.turnSnapOff : labels.turnSnapOn;
      },
      run: () => layout.toggleSnapToGrid(),
    },
    {
      // The grid (CV-02.3): the design preview's lines, or dots; remembered per user.
      id: "view.gridStyle",
      get label() {
        return layout.gridStyle === "lines" ? labels.useDotGrid : labels.useLineGrid;
      },
      run: () => layout.setGridStyle(layout.gridStyle === "lines" ? "dots" : "lines"),
    },
    {
      id: "view.comments",
      get label() {
        return layout.areCommentsShown ? labels.hideComments : labels.showComments;
      },
      run: () => setCommentsShown(!layout.areCommentsShown),
    },
    {
      // Focus mode (CV-21): dims the tables not linked to the selected ones, as F does in the
      // design preview.
      id: "view.focusMode",
      get label() {
        return layout.isFocusModeOn
          ? messages.commandPalette.actions.stopFocus
          : messages.focusMode;
      },
      shortcut: "F",
      run: () => layout.toggleFocusMode(),
    },
    {
      id: "view.collapseAllTables",
      label: messages.tableEditing.collapseAll,
      isAvailable: () => isEditable() && index.tables.length > 0,
      run: () => void actions.setAllTablesCollapsed(true),
    },
    {
      id: "view.expandAllTables",
      label: messages.tableEditing.expandAll,
      isAvailable: () => isEditable() && index.tables.length > 0,
      run: () => void actions.setAllTablesCollapsed(false),
    },
    {
      // The minimap (CV-04.1), shown or hidden as Alt/Option+M does in the design preview;
      // remembered per user.
      id: "view.minimap",
      get label() {
        return layout.isMinimapOpen ? labels.hideMinimap : labels.showMinimap;
      },
      shortcut: "Alt+M",
      run: () => layout.toggleMinimap(),
    },
    {
      id: "view.leftPanel",
      label: messages.toggleLeftPanel,
      shortcut: "Mod+Shift+\\",
      worksWhileTyping: true,
      run: () => layout.toggleLeftPanel(),
    },
    {
      id: "view.rightPanel",
      label: messages.toggleRightPanel,
      run: () => layout.setRightPanelOpen(!layout.isRightPanelOpen),
    },
    // F6 and Shift+F6 move between the top bar, the panels, the canvas and the status bar
    // (TH-04.5), from text fields too.
    {
      id: "view.nextRegion",
      label: messages.canvas.nextRegion,
      shortcut: "F6",
      worksWhileTyping: true,
      isAvailable: () => !layout.isPresenting,
      run: () => focusNextRegion(1),
    },
    {
      id: "view.previousRegion",
      label: messages.canvas.previousRegion,
      shortcut: "Shift+F6",
      worksWhileTyping: true,
      isAvailable: () => !layout.isPresenting,
      run: () => focusNextRegion(-1),
    },
    {
      id: "view.memoryPanel",
      label: labels.memoryPanel,
      isChecked: () => layout.isMemoryPanelShown,
      run: () => layout.toggleMemoryPanel(),
    },
    {
      id: "help.keyboardShortcuts",
      label: labels.keyboardShortcuts,
      shortcut: "Mod+/",
      worksWhileTyping: true,
      run: openShortcutsSheet,
    },
    {
      id: "help.docs",
      label: labels.docs,
      run: () => window.open(docsUrl, "_blank", "noopener"),
    },
    { id: "help.about", label: labels.about, run: openAboutDialog },
    {
      id: "canvas.selectTool",
      label: messages.selectTool,
      shortcut: "V",
      run: () => (canvas.tool = "select"),
    },
    {
      id: "canvas.panTool",
      label: messages.panTool,
      shortcut: "H",
      run: () => (canvas.tool = "pan"),
    },
    {
      id: "canvas.clearSelection",
      label: messages.canvas.clearSelection,
      shortcut: "Escape",
      run: () => {
        selection.clear();
        // From inside the canvas, Escape also focuses the canvas region (TH-04.5).
        focusCanvasRegionFromInside();
      },
    },
  ];
  // Arrow keys move the selected tables one grid step, four with Shift (SE-11.1).
  const nudges = [
    ["canvas.nudgeLeft", "ArrowLeft", -1, 0],
    ["canvas.nudgeRight", "ArrowRight", 1, 0],
    ["canvas.nudgeUp", "ArrowUp", 0, -1],
    ["canvas.nudgeDown", "ArrowDown", 0, 1],
  ] as const;
  for (const [commandId, key, stepX, stepY] of nudges) {
    for (const isFar of [false, true]) {
      const distance = snapStep * (isFar ? 4 : 1);
      commands.push({
        id: (isFar ? `${commandId}Far` : commandId) as CommandId,
        label: messages.canvas.nudgeSelection(key, isFar),
        shortcut: isFar ? `Shift+${key}` : key,
        isCanvasKey: true,
        // The selected tables, note or group (its tables), as in the design preview.
        isAvailable: () =>
          isEditable() &&
          (selectedTableIds().length > 0 ||
            selectedOnly("note") !== undefined ||
            (selectedOnly("group") !== undefined &&
              index.tableCountOf(selectedOnly("group")!.id) > 0)),
        run: () => {
          const group = selectedOnly("group");
          const note = selectedOnly("note");
          const nudgedIds = group
            ? index.tablesOf(group.id).map((table) => table.id)
            : note
              ? [note.id]
              : selectedTableIds();
          void actions.nudgeTables(nudgedIds, stepX * distance, stepY * distance);
        },
      });
    }
  }
  // Alt+ArrowLeft and Alt+ArrowRight narrow and widen the one selected table a grid step,
  // Alt+Shift+ArrowRight fits it to its content (TH-04.1, D8), as in the design preview.
  const selectedTableId = () => {
    const tableIds = selectedTableIds();
    return tableIds.length === 1 ? tableIds[0] : undefined;
  };
  const widthCommands = [
    ["canvas.narrowTable", messages.canvas.narrowTable, "Alt+ArrowLeft", -snapStep],
    ["canvas.widenTable", messages.canvas.widenTable, "Alt+ArrowRight", snapStep],
  ] as const;
  for (const [commandId, label, shortcut, deltaWidth] of widthCommands) {
    commands.push({
      id: commandId,
      label,
      shortcut,
      isCanvasKey: true,
      isAvailable: () => isEditable() && selectedTableId() !== undefined,
      run: () => canvas.callbacks.stepTableWidth(selectedTableId()!, deltaWidth),
    });
  }
  commands.push({
    id: "canvas.fitTableWidth",
    label: messages.canvas.fitTableWidth,
    shortcut: "Alt+Shift+ArrowRight",
    isCanvasKey: true,
    isAvailable: () => isEditable() && selectedTableId() !== undefined,
    run: () => canvas.callbacks.fitTableWidth(selectedTableId()!),
  });
  if (canGoFullscreen()) {
    commands.push({
      id: "view.fullscreen",
      label: labels.fullscreen,
      shortcut: "F11",
      run: toggleFullscreen,
    });
  }
  return isServerMode
    ? commands.filter((command) => !staticModeOnlyCommandIds.has(command.id))
    : commands;
}
