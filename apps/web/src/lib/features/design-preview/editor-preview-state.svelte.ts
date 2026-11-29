// State for the editor's design preview: which table is selected, the zoom level, the open panels
// and a request to locate a table on the canvas. A rune-based class provided through context
// (11-ui-architecture.md, State); the real editor splits this into SelectionState,
// ViewportState and LayoutState in Phase 1. Panel widths, open state and tabs are remembered in
// browser storage (NV-01).
import { getContext, setContext } from "svelte";

export type LeftPanelTab = "tables" | "inspector";
export type EditorView = "canvas" | "code" | "split";

type RememberedLayout = {
  leftPanelTab: LeftPanelTab;
  leftPanelWidth: number;
  isLeftPanelOpen: boolean;
  isRightPanelOpen: boolean;
};

export const leftPanelMinimumWidth = 240;
export const leftPanelMaximumWidth = 520;
const leftPanelDefaultWidth = 300;
const layoutStorageKey = "dbtablesketch.editor-layout";
const zoomLevels = [0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5];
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
  selectedTableId = $state<string | null>(null);
  zoom = $state(1);
  view = $state<EditorView>("canvas");
  leftPanelTab = $state<LeftPanelTab>("tables");
  leftPanelWidth = $state(leftPanelDefaultWidth);
  isLeftPanelOpen = $state(true);
  isRightPanelOpen = $state(true);
  /** The table the canvas should scroll into view; `sequence` repeats a request for one table. */
  locateRequest = $state<{ tableId: string; sequence: number } | null>(null);
  /** Counts fit to view requests; the canvas fits the diagram whenever it changes (CV-17). */
  fitToViewRequest = $state(1);

  constructor() {
    const rememberedLayout = readRememberedLayout();
    this.leftPanelTab = rememberedLayout.leftPanelTab ?? "tables";
    this.leftPanelWidth = clampPanelWidth(rememberedLayout.leftPanelWidth ?? leftPanelDefaultWidth);
    this.isLeftPanelOpen = isScreenAtLeast(768) && (rememberedLayout.isLeftPanelOpen ?? true);
    this.isRightPanelOpen = isScreenAtLeast(1024) && (rememberedLayout.isRightPanelOpen ?? true);
  }

  selectTable(tableId: string | null) {
    this.selectedTableId = tableId;
  }

  /** Select a table, show it in the inspector and scroll the canvas to it (NV-02, CV-08). */
  locateTable(tableId: string) {
    this.selectedTableId = tableId;
    this.locateRequest = { tableId, sequence: (this.locateRequest?.sequence ?? 0) + 1 };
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

  zoomIn() {
    this.zoom = zoomLevels.find((level) => level > this.zoom) ?? this.zoom;
  }

  zoomOut() {
    this.zoom = [...zoomLevels].reverse().find((level) => level < this.zoom) ?? this.zoom;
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
