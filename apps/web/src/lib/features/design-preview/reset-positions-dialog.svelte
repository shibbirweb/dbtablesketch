<script lang="ts">
  // Asks before Reset all positions, which moves every table and note to a tidy layout by
  // relationships (canvas/auto-layout.ts) and puts every line back on its automatic route. One
  // undo step, then the view fits the diagram.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { tick } from "svelte";

  import { messages } from "#lib/i18n/en.ts";

  import { tidyLayout } from "./canvas/auto-layout.ts";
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
</script>

<Dialog.Root
  open={editor.isResetPositionsDialogOpen}
  onOpenChange={(open) => (editor.isResetPositionsDialogOpen = open)}
>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{messages.resetAllPositionsTitle}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {messages.resetAllPositionsDescription}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => (editor.isResetPositionsDialogOpen = false)}>
        {messages.resetAllPositionsCancel}
      </Button>
      <Button onclick={resetAllPositions}>{messages.resetAllPositions}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
