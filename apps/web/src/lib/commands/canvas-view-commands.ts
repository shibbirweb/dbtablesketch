// The commands that only change how the canvas is looked at: zoom, fit, the tools, the selection,
// the minimap and what the tables show. The editor registers them among its own
// (editor-commands.ts); a read-only canvas (features/shell/read-only-canvas.svelte) has only these,
// so none of its shortcuts can edit or save.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import type { CanvasState } from "#lib/features/canvas/canvas-state.svelte.ts";
import { focusCanvasRegionFromInside } from "#lib/features/shell/focus-outside-region.ts";
import { focusNextRegion } from "#lib/features/shell/region-cycle.ts";
import { messages } from "#lib/i18n/en.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";
import type { ViewportState } from "#lib/state/viewport-state.svelte.ts";

import type { EditorCommand } from "./command-registry.ts";

export type CanvasViewDependencies = {
  /** The two tables a line joins, for zooming to a selected line (SE-08.2). */
  lineTableIds: (relationshipId: string) => string[];
  /** Shows or hides comments on the canvas, resizing the tables (CO-12.3). */
  setCommentsShown: (isShown: boolean) => void;
  canvas: CanvasState;
  index: DiagramIndex;
  layout: LayoutState;
  selection: SelectionState;
  viewport: ViewportState;
};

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

export function createCanvasViewCommands(dependencies: CanvasViewDependencies): EditorCommand[] {
  const { lineTableIds, setCommentsShown, canvas, index, layout, selection, viewport } =
    dependencies;
  const labels = messages.menus;
  return [
    {
      id: "edit.selectAll",
      label: labels.selectAll,
      shortcut: "Mod+A",
      isAvailable: () => index.tables.length > 0,
      run: () => selection.selectMany(index.tables.map((entry) => entry.id)),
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
}
