// The design preview's canvas, for the jumps from and to its code (CM-07).
import {
  isHeaderInView,
  showCodeBesideCanvas,
  type JumpCanvas,
} from "#lib/features/code-mode/code-jump.svelte.ts";

import type { EditorPreviewState } from "./editor-preview-state.svelte.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";

export function previewJumpCanvas(editor: EditorPreviewState, diagram: PreviewDiagram): JumpCanvas {
  /** Pans to the first of the tables when none is in view. */
  function panTo(tableIds: string[]): void {
    const { x, y, width, height } = editor.viewRectangle;
    const isInView = (tableId: string) => {
      const table = diagram.table(tableId);
      return (
        table !== undefined &&
        isHeaderInView({ x: table.x, y: table.y, w: table.width }, { x, y, w: width, h: height })
      );
    };
    if (!tableIds.some(isInView)) {
      editor.panToTable(tableIds[0]!);
    }
  }

  return {
    selected: () => {
      const { selection } = editor;
      return selection?.kind === "table" || selection?.kind === "relationship"
        ? { kind: selection.kind, id: selection.id }
        : null;
    },
    isBesideCode: () => editor.shownView === "split",
    showCode: () => showCodeBesideCanvas(editor),
    show: ({ kind, id }) => {
      if (kind === "table") {
        editor.selectTable(id);
        panTo([id]);
        return;
      }
      // The preview draws no line for a relationship it cannot hold.
      const relationship = diagram.relationships.find((candidate) => candidate.id === id);
      if (relationship) {
        editor.select({ kind: "relationship", id });
        panTo([relationship.fromTableId, relationship.toTableId]);
      }
    },
  };
}
