// UI state for the editor's design preview: the selection, the canvas tool, zoom and requests to
// locate or fit, on top of the shared LayoutState (panels, tabs, snap, comments). The real
// editor uses SelectionState and ViewportState instead (11-ui-architecture.md, State).
import { getContext, setContext } from "svelte";

import { LayoutState, provideLayoutState } from "#lib/state/layout-state.svelte.ts";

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
  /** Counts fit to view requests; the canvas fits the diagram whenever it changes (CV-17). */
  fitToViewRequest = $state(1);
  /** A column whose name field should take focus once it is rendered. */
  columnToFocus = $state<string | null>(null);
  /** A table whose name field in the Tables list should open for renaming (TB-02.2, TB-03). */
  tableToRename = $state<string | null>(null);
  /** A note that should open for writing once it is rendered. */
  noteToEdit = $state<string | null>(null);
  /** Set when a keyboard action opens the relationship popup, so focus moves into it. */
  isRelationshipPopupFocusWanted = $state(false);
  /** The diagram point in the middle of the view, where toolbar and shortcut adds go. */
  viewCenter = $state({ x: 400, y: 300 });

  /** The table open for editing in the Tables list (CO-02). */
  openTableId = $state<string | null>(null);
  selectedTableId = $derived(this.selection?.kind === "table" ? this.selection.id : null);

  selectTable(tableId: string | null) {
    this.selection = tableId === null ? null : { kind: "table", id: tableId };
    this.openTableId = tableId;
  }

  /** A table stays open in the Tables list while one of its relationships is selected. */
  select(selection: Selection | null) {
    this.selection = selection;
    if (selection === null || selection.kind === "table") {
      this.openTableId = selection?.id ?? null;
    }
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
    this.locateRequest = { tableId, sequence: (this.locateRequest?.sequence ?? 0) + 1 };
  }

  /** Open a table in the Tables list and put the cursor in a column's name. */
  editColumn(tableId: string, columnId: string) {
    this.selectTable(tableId);
    this.showLeftPanelTab("tables");
    this.columnToFocus = columnId;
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
