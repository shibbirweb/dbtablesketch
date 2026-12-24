// UI state for the editor's design preview: the selection, the canvas tool, zoom and requests to
// locate or fit, on top of the shared LayoutState (panels, tabs, snap, comments). The real
// editor uses SelectionState and ViewportState instead (11-ui-architecture.md, State).
import { getContext, setContext, tick } from "svelte";

import { LayoutState, provideLayoutState } from "#lib/state/layout-state.svelte.ts";

import type { SampleNote, SampleRelationship, SampleTable } from "./sample-schema.ts";

export {
  leftPanelMaximumWidth,
  leftPanelMinimumWidth,
  snapStep,
  type EditorView,
  type LeftPanelTab,
} from "#lib/state/layout-state.svelte.ts";

export type CanvasTool = "select" | "pan";
export type Selection = { kind: "table" | "note" | "group" | "relationship"; id: string };

/** Zoom steps for the buttons and keys (CV-17.2); pinch and wheel zoom anywhere from 10% to 200%. */
const zoomLevels = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2];
const contextKey = Symbol("editor-preview-state");

export class EditorPreviewState extends LayoutState {
  selection = $state<Selection | null>(null);
  tool = $state<CanvasTool>("select");
  zoom = $state(1);
  /** The table the canvas should scroll into view; `sequence` repeats a request for one table. */
  locateRequest = $state<{ tableId: string; sequence: number } | null>(null);
  /** A table the Tables list should show, opening its collapsed group (feature 15). */
  revealRequest = $state<{ tableId: string; sequence: number } | null>(null);
  /** The group the canvas should scroll into view; `sequence` repeats a request. */
  locateGroupRequest = $state<{ groupId: string; sequence: number } | null>(null);
  /** Counts zoom to selection requests (feature 22, Shift+2). */
  zoomToSelectionRequest = $state(0);
  /** Counts fit to view requests; the canvas fits the diagram whenever it changes (CV-17). */
  fitToViewRequest = $state(1);
  /** A column whose name field should take focus once it is rendered. */
  columnToFocus = $state<string | null>(null);
  /** A table whose name field in the Tables list should open for renaming (TB-02.2, TB-03). */
  tableToRename = $state<string | null>(null);
  /** A note that should open for writing once it is rendered. */
  noteToEdit = $state<string | null>(null);
  /** A group whose name field on the canvas should open for renaming. */
  groupToRename = $state<string | null>(null);
  /**
   * Copied tables (with the lines between them) and notes (feature 16), kept in the page;
   * `pasteCount` moves each paste a little further.
   */
  clipboard = $state<{
    tables: SampleTable[];
    relationships: SampleRelationship[];
    notes: SampleNote[];
  } | null>(null);
  pasteCount = $state(0);
  /** The command palette, Ctrl/Cmd+K (feature 26). */
  isCommandPaletteOpen = $state(false);
  /** Focus mode (feature 27, F): tables not linked to the selected ones are dimmed. */
  isFocusModeOn = $state(false);
  /** Which columns tables show on the canvas (feature 28). */
  columnDisplay = $state<"all" | "keys" | "names">("all");
  /** What relationship lines are labelled with (feature 32). */
  lineLabels = $state<"none" | "kind" | "name">("none");
  /** The Tables list search, also highlighting matches on the canvas (feature 33). */
  tableSearchText = $state("");
  /** Whether the keyboard shortcuts sheet is open (feature 20). */
  isShortcutsDialogOpen = $state(false);
  /** Whether the About dialog is open (PG-10.3). */
  isAboutDialogOpen = $state(false);
  /** Whether the Diagram settings dialog is open (DM-05.1). */
  isDiagramSettingsDialogOpen = $state(false);
  /** Whether the Reset all positions confirmation is open. */
  isResetPositionsDialogOpen = $state(false);
  /** Whether a selected group's toolbar (color, Rename, Delete) is open, like the note's. */
  isGroupToolbarShown = $state(false);
  /** Set when a keyboard action opens the relationship popup, so focus moves into it. */
  isRelationshipPopupFocusWanted = $state(false);
  /**
   * Where the canvas looked when it left the page for Code (CM-02.2): the zoom and the diagram
   * point at its top left, as the real canvas comes back to its saved view.
   */
  leftCanvasView: { x: number; y: number; zoom: number } | null = null;
  /** The diagram point in the middle of the view, where toolbar and shortcut adds go. */
  viewCenter = $state({ x: 400, y: 300 });
  /** The part of the diagram in view. */
  viewRectangle = $state.raw({ x: 0, y: 0, width: 800, height: 600 });

  /** The table open for editing in the Tables list (CO-02). */
  openTableId = $state<string | null>(null);
  selectedTableId = $derived(this.selection?.kind === "table" ? this.selection.id : null);
  /**
   * Two or more selected tables (Shift-click, the lasso, Ctrl/Cmd+A). While it is set,
   * `selection` is null, so the single-table actions (add column, rename) do not apply.
   */
  multipleTableIds = $state<string[]>([]);
  /** Every selected table: the several ones, or the one selected table. */
  selectedTableIds = $derived(
    this.multipleTableIds.length > 0
      ? this.multipleTableIds
      : this.selectedTableId
        ? [this.selectedTableId]
        : [],
  );
  hasMultipleTablesSelected = $derived(this.multipleTableIds.length > 1);
  hasAnySelection = $derived(this.selection !== null || this.multipleTableIds.length > 0);

  /** The column the docs' Show on canvas led to (CO-16.2), while its table stays selected. */
  private shownColumn = $state.raw<{ tableId: string; columnId: string } | null>(null);
  selectedColumnId = $derived(
    this.shownColumn !== null && this.shownColumn.tableId === this.selectedTableId
      ? this.shownColumn.columnId
      : null,
  );

  selectTable(tableId: string | null) {
    this.multipleTableIds = [];
    this.selection = tableId === null ? null : { kind: "table", id: tableId };
    this.openTableId = tableId;
  }

  /** A table stays open in the Tables list while one of its relationships is selected. */
  select(selection: Selection | null) {
    this.multipleTableIds = [];
    this.selection = selection;
    if (selection === null || selection.kind === "table") {
      this.openTableId = selection?.id ?? null;
    }
  }

  /**
   * Selects these tables: none clears the selection, one selects it as usual, several select
   * them all and show the Inspector (if the left panel is open), which lists them.
   */
  selectTables(tableIds: string[]) {
    const uniqueTableIds = tableIds.filter((tableId, index) => tableIds.indexOf(tableId) === index);
    const [onlyTableId] = uniqueTableIds;
    if (uniqueTableIds.length === 0) {
      this.select(null);
    } else if (uniqueTableIds.length === 1 && onlyTableId) {
      this.selectTable(onlyTableId);
    } else {
      this.selection = null;
      this.openTableId = null;
      this.multipleTableIds = uniqueTableIds;
      if (this.isLeftPanelOpen) {
        this.setLeftPanelTab("inspector");
      }
    }
  }

  /** Shift-click: adds a table to the selection, or takes it out. */
  toggleTableSelection(tableId: string) {
    this.selectTables(
      this.selectedTableIds.includes(tableId)
        ? this.selectedTableIds.filter((selectedTableId) => selectedTableId !== tableId)
        : [...this.selectedTableIds, tableId],
    );
  }

  isTableSelected(tableId: string): boolean {
    return this.selectedTableIds.includes(tableId);
  }

  /** Presentation mode (feature 5, CV-20); the state and `stopPresenting` are LayoutState's. */
  startPresenting() {
    this.select(null);
    this.isPresenting = true;
    // The panels are gone once the page updates; then the diagram fills the bigger view.
    void tick().then(() => this.fitToView());
  }

  toggleGroupToolbar() {
    this.isGroupToolbarShown = !this.isGroupToolbarShown;
  }

  /** Leaves a relationship: back to the table open in the list, or to nothing. */
  closeRelationship() {
    this.selectTable(this.openTableId);
  }

  isSelected(kind: Selection["kind"], id: string): boolean {
    return this.selection?.kind === kind && this.selection.id === id;
  }

  /** Select a table and scroll the canvas to it (NV-02, CV-08). */
  locateTable(tableId: string) {
    this.selectTable(tableId);
    this.panToTable(tableId);
  }

  /** Scroll the canvas to a table and leave the selection. */
  panToTable(tableId: string) {
    this.locateRequest = { tableId, sequence: (this.locateRequest?.sequence ?? 0) + 1 };
  }

  /** Select a group and scroll the canvas to it, like locating a table. */
  locateGroup(groupId: string) {
    this.select({ kind: "group", id: groupId });
    this.locateGroupRequest = {
      groupId,
      sequence: (this.locateGroupRequest?.sequence ?? 0) + 1,
    };
  }

  /** Open a table in the Tables list and put the cursor in a column's name. */
  editColumn(tableId: string, columnId: string) {
    this.revealTableInList(tableId);
    this.columnToFocus = columnId;
  }

  /** The docs' Show on canvas for a column: its table located, and the column marked and in focus. */
  showColumn(tableId: string, columnId: string) {
    this.locateTable(tableId);
    this.editColumn(tableId, columnId);
    this.shownColumn = { tableId, columnId };
  }

  /**
   * Double-clicking a table on the canvas (feature 15): the Tables list opens its group if it is
   * collapsed, opens the table and scrolls to it.
   */
  revealTableInList(tableId: string) {
    this.selectTable(tableId);
    this.showLeftPanelTab("tables");
    this.revealRequest = { tableId, sequence: (this.revealRequest?.sequence ?? 0) + 1 };
  }

  zoomIn() {
    this.zoom = zoomLevels.find((level) => level > this.zoom + 0.001) ?? this.zoom;
  }

  zoomOut() {
    this.zoom = [...zoomLevels].reverse().find((level) => level < this.zoom - 0.001) ?? this.zoom;
  }

  resetZoom() {
    this.zoom = 1;
  }

  setZoom(zoom: number) {
    this.zoom = Math.min(zoomLevels.at(-1) ?? 1, Math.max(zoomLevels[0] ?? 1, zoom));
  }

  zoomToSelection() {
    this.zoomToSelectionRequest += 1;
  }

  fitToView() {
    this.fitToViewRequest += 1;
  }
}

/** Provides the preview's state, which is also the shell's LayoutState. */
export function provideEditorPreviewState(): EditorPreviewState {
  const state = provideLayoutState(new EditorPreviewState());
  return setContext(contextKey, state);
}

export function useEditorPreviewState(): EditorPreviewState {
  return getContext<EditorPreviewState>(contextKey);
}
