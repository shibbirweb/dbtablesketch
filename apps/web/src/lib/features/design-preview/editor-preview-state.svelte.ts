// UI state for the editor's design preview: the selection, the canvas tool, zoom, the open
// panels and requests to locate or fit. A rune-based class provided through context
// (11-ui-architecture.md, State); the real editor splits this into SelectionState,
// ViewportState and LayoutState in Phase 1. Panel widths, open state, tabs, the minimap and snap
// to grid are remembered in browser storage (NV-01), and so is the last export format.
import { getContext, setContext } from "svelte";

import {
  defaultExportFormatId,
  isExportFormatId,
  type ExportFormatId,
} from "#lib/features/import-export/export-formats.ts";

export type LeftPanelTab = "tables" | "inspector";
export type EditorView = "canvas" | "code" | "split";
export type CanvasTool = "select" | "pan";
export type Selection = { kind: "table" | "note" | "group" | "relationship"; id: string };

type RememberedLayout = {
  leftPanelTab: LeftPanelTab;
  leftPanelWidth: number;
  isLeftPanelOpen: boolean;
  isRightPanelOpen: boolean;
  isMinimapOpen: boolean;
  isLinkDetailsShown: boolean;
  areCommentsShown: boolean;
  areCommentFieldsShown: boolean;
  isRelationshipPopupExpanded: boolean;
  isNoteToolbarShown: boolean;
  isSnapToGridOn: boolean;
  exportFormat: ExportFormatId;
};

export const leftPanelMinimumWidth = 300;
export const leftPanelMaximumWidth = 560;
/** Moves snap to half a grid cell (CV-14). */
export const snapStep = 12;
const leftPanelDefaultWidth = 360;
const layoutStorageKey = "dbtablesketch.editor-layout";
/** Zoom steps for the buttons and keys (CV-17.2); pinch and wheel zoom anywhere from 10% to 200%. */
const zoomLevels = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2];
const contextKey = Symbol("editor-preview-state");

function readRememberedLayout(): Partial<RememberedLayout> {
  try {
    const storedLayout = localStorage.getItem(layoutStorageKey);
    return storedLayout ? (JSON.parse(storedLayout) as Partial<RememberedLayout>) : {};
  } catch {
    return {};
  }
}

/** Panels start open only where they fit beside the canvas (the md and lg breakpoints). */
function isScreenAtLeast(width: number): boolean {
  return typeof window !== "undefined" && window.matchMedia(`(min-width: ${width}px)`).matches;
}

export class EditorPreviewState {
  selection = $state<Selection | null>(null);
  tool = $state<CanvasTool>("select");
  zoom = $state(1);
  view = $state<EditorView>("canvas");
  leftPanelTab = $state<LeftPanelTab>("tables");
  leftPanelWidth = $state(leftPanelDefaultWidth);
  isLeftPanelOpen = $state(true);
  isRightPanelOpen = $state(true);
  isMinimapOpen = $state(true);
  isSnapToGridOn = $state(true);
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
  /** Whether linked columns show their relationship chips in the Tables list. */
  isLinkDetailsShown = $state(false);
  /** Whether table and column comments show on the canvas under their header and rows (CO-12.3). */
  areCommentsShown = $state(false);
  /** Whether every column in the Tables list shows its comment field (CO-12). */
  areCommentFieldsShown = $state(false);
  /** Whether the relationship popup shows every option or only the kind (RL-03). */
  isRelationshipPopupExpanded = $state(false);
  /** Whether a selected note shows its color, size and delete toolbar (SN-02, SN-03). */
  isNoteToolbarShown = $state(false);
  /** Whether the export dialog is open (EX-01). */
  isExportDialogOpen = $state(false);
  /** The format the export dialog shows: the one picked from the menu, or the last one used. */
  exportFormat = $state<ExportFormatId>(defaultExportFormatId);
  selectedTableId = $derived(this.selection?.kind === "table" ? this.selection.id : null);

  constructor() {
    const rememberedLayout = readRememberedLayout();
    this.leftPanelTab = rememberedLayout.leftPanelTab ?? "tables";
    this.leftPanelWidth = clampPanelWidth(rememberedLayout.leftPanelWidth ?? leftPanelDefaultWidth);
    this.isLeftPanelOpen = isScreenAtLeast(768) && (rememberedLayout.isLeftPanelOpen ?? true);
    this.isRightPanelOpen = isScreenAtLeast(1024) && (rememberedLayout.isRightPanelOpen ?? true);
    this.isMinimapOpen = rememberedLayout.isMinimapOpen ?? isScreenAtLeast(768);
    this.isLinkDetailsShown = rememberedLayout.isLinkDetailsShown ?? false;
    this.areCommentsShown = rememberedLayout.areCommentsShown ?? false;
    this.areCommentFieldsShown = rememberedLayout.areCommentFieldsShown ?? false;
    this.isRelationshipPopupExpanded = rememberedLayout.isRelationshipPopupExpanded ?? false;
    this.isNoteToolbarShown = rememberedLayout.isNoteToolbarShown ?? false;
    this.isSnapToGridOn = rememberedLayout.isSnapToGridOn ?? true;
    this.exportFormat = isExportFormatId(rememberedLayout.exportFormat)
      ? rememberedLayout.exportFormat
      : defaultExportFormatId;
  }

  /** Opens the export dialog on a format, or on the last format used (File > Export..., Mod+E). */
  openExport(formatId?: ExportFormatId) {
    if (formatId) {
      this.chooseExportFormat(formatId);
    }
    this.isExportDialogOpen = true;
  }

  closeExport() {
    this.isExportDialogOpen = false;
  }

  chooseExportFormat(formatId: ExportFormatId) {
    this.exportFormat = formatId;
    this.rememberLayout();
  }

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

  toggleNoteToolbar() {
    this.isNoteToolbarShown = !this.isNoteToolbarShown;
    this.rememberLayout();
  }

  toggleRelationshipPopupExpanded() {
    this.isRelationshipPopupExpanded = !this.isRelationshipPopupExpanded;
    this.rememberLayout();
  }

  toggleCommentFields() {
    this.areCommentFieldsShown = !this.areCommentFieldsShown;
    this.rememberLayout();
  }

  toggleComments() {
    this.areCommentsShown = !this.areCommentsShown;
    this.rememberLayout();
  }

  toggleLinkDetails() {
    this.isLinkDetailsShown = !this.isLinkDetailsShown;
    this.rememberLayout();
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

  showLeftPanelTab(tab: LeftPanelTab) {
    this.leftPanelTab = tab;
    this.isLeftPanelOpen = true;
    this.rememberLayout();
  }

  /** Open the Tables tab and focus its search box (NV-07). */
  focusTableSearch() {
    this.showLeftPanelTab("tables");
    requestAnimationFrame(() => document.getElementById("tables-search")?.focus());
  }

  setLeftPanelTab(tab: LeftPanelTab) {
    this.leftPanelTab = tab;
    this.rememberLayout();
  }

  setLeftPanelWidth(width: number) {
    this.leftPanelWidth = clampPanelWidth(width);
    this.rememberLayout();
  }

  toggleLeftPanel() {
    this.isLeftPanelOpen = !this.isLeftPanelOpen;
    this.rememberLayout();
  }

  setRightPanelOpen(isOpen: boolean) {
    this.isRightPanelOpen = isOpen;
    this.rememberLayout();
  }

  toggleMinimap() {
    this.isMinimapOpen = !this.isMinimapOpen;
    this.rememberLayout();
  }

  toggleSnapToGrid() {
    this.isSnapToGridOn = !this.isSnapToGridOn;
    this.rememberLayout();
  }

  /** Rounds a canvas position to the snap step when snapping is on. */
  snap(position: number): number {
    return this.isSnapToGridOn ? Math.round(position / snapStep) * snapStep : position;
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

  private rememberLayout() {
    const layout: RememberedLayout = {
      leftPanelTab: this.leftPanelTab,
      leftPanelWidth: this.leftPanelWidth,
      isLeftPanelOpen: this.isLeftPanelOpen,
      isRightPanelOpen: this.isRightPanelOpen,
      isMinimapOpen: this.isMinimapOpen,
      isLinkDetailsShown: this.isLinkDetailsShown,
      areCommentsShown: this.areCommentsShown,
      areCommentFieldsShown: this.areCommentFieldsShown,
      isRelationshipPopupExpanded: this.isRelationshipPopupExpanded,
      isNoteToolbarShown: this.isNoteToolbarShown,
      isSnapToGridOn: this.isSnapToGridOn,
      exportFormat: this.exportFormat,
    };
    try {
      localStorage.setItem(layoutStorageKey, JSON.stringify(layout));
    } catch {
      // Storage can be blocked (private windows); the layout then lasts for this visit only.
    }
  }
}

function clampPanelWidth(width: number): number {
  return Math.min(leftPanelMaximumWidth, Math.max(leftPanelMinimumWidth, Math.round(width)));
}

export function provideEditorPreviewState(): EditorPreviewState {
  return setContext(contextKey, new EditorPreviewState());
}

export function useEditorPreviewState(): EditorPreviewState {
  return getContext<EditorPreviewState>(contextKey);
}
