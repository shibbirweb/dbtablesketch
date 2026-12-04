<script lang="ts">
  // Asks before Reset all positions, which moves every table and note to a tidy layout by
  // relationships (`canvas-ui/auto-layout.ts`, shared with the core's `layout.auto`) and puts
  // every line back on its automatic route. One undo step, then the view fits the diagram. The
  // dialog itself is shared with the real canvas.
  import { tick } from "svelte";

  import { tidyLayout } from "#lib/features/canvas-ui/auto-layout.ts";
  import ResetPositionsDialogView from "#lib/features/canvas-ui/reset-positions-dialog-view.svelte";

  import { tableHeight } from "./canvas/table-geometry.ts";
  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();

  function resetAllPositions() {
    const layout = tidyLayout({
      tables: diagram.tables,
      relationships: diagram.relationships,
      groups: diagram.groups,
      notes: diagram.notes,
      tableHeight: (table) => tableHeight(table, editor.areCommentsShown),
      snap: (position) => editor.snap(position),
    });
    diagram.resetAllPositions(layout.tablePositions, layout.notePositions);
    editor.isResetPositionsDialogOpen = false;
    // Fit once the moved tables are drawn, so the view measures the new layout.
    void tick().then(() => editor.fitToView());
  }

  /**
   * Once the dialog closes the focus goes back to the page, not to the `...` button, so canvas
   * keys such as Shift+1 work at once, as on the real canvas (CV-05.1).
   */
  function returnFocusToCanvas(event: Event) {
    event.preventDefault();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }
</script>

<ResetPositionsDialogView
  isOpen={editor.isResetPositionsDialogOpen}
  onOpenChange={(isOpen) => (editor.isResetPositionsDialogOpen = isOpen)}
  onConfirm={resetAllPositions}
  onCloseAutoFocus={returnFocusToCanvas}
/>
