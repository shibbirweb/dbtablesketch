<script lang="ts">
  // The name field in a table's header while it is renamed on the canvas (CV-13): it opens with
  // the text selected; Enter or leaving the field saves the new name as one undo step and Escape
  // cancels.
  import { messages } from "#lib/i18n/en.ts";

  import { useCanvasState } from "../canvas-state.svelte.ts";

  let { tableId, tableName }: { tableId: string; tableName: string } = $props();

  const canvas = useCanvasState();
  let isCancelled = false;

  function selectText(input: HTMLInputElement) {
    isCancelled = false;
    input.focus();
    input.select();
  }

  function finishRename(input: HTMLInputElement) {
    if (canvas.renamingTableId !== tableId) {
      return;
    }
    canvas.renamingTableId = null;
    if (!isCancelled && input.value !== tableName) {
      void canvas.callbacks.renameTable(tableId, input.value);
    }
  }

  function handleKeydown(event: KeyboardEvent) {
    event.stopPropagation();
    const input = event.currentTarget as HTMLInputElement;
    if (event.key === "Enter") {
      event.preventDefault();
      finishRename(input);
    } else if (event.key === "Escape") {
      event.preventDefault();
      isCancelled = true;
      canvas.renamingTableId = null;
    }
  }
</script>

<input
  {@attach selectText}
  class="nodrag nopan nowheel h-6 min-w-0 flex-1 rounded border border-blueprint bg-background px-1 font-mono text-[12px] font-semibold text-foreground focus-visible:outline-none"
  value={tableName}
  spellcheck="false"
  aria-label={messages.canvas.renameTable(tableName)}
  onkeydown={handleKeydown}
  onblur={(event) => finishRename(event.currentTarget)}
/>
