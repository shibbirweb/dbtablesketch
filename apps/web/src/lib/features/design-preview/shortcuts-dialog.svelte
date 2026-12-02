<script lang="ts">
  // Help > Keyboard shortcuts and Ctrl/Cmd+/ (feature 20): the shared shortcuts sheet
  // (`canvas-ui/shortcuts-sheet`), opened from the preview's state.
  import ShortcutsSheet from "#lib/features/canvas-ui/shortcuts-sheet.svelte";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";

  const editor = useEditorPreviewState();
</script>

<ShortcutsSheet
  isOpen={editor.isShortcutsDialogOpen}
  onOpenChange={(isOpen) => (editor.isShortcutsDialogOpen = isOpen)}
/>
