<script lang="ts">
  // A table's colored header: its name and a comment icon. Double-clicking it opens the name
  // for editing with the text selected (CV-13.1); Enter or leaving the field saves it as one
  // undo step and Escape cancels (CV-13.2). Shared by every table node.
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";
  import type { TableRender } from "@dbtablesketch/core-protocol";

  import { messages } from "#lib/i18n/en.ts";

  import { tableHeaderHeight } from "../canvas-geometry.ts";
  import { useCanvasState } from "../canvas-state.svelte.ts";

  let { table, isRounded = false }: { table: TableRender; isRounded?: boolean } = $props();

  const canvas = useCanvasState();
  const isRenaming = $derived(canvas.renamingTableId === table.id);
  let isCancelled = false;

  function startRename() {
    if (canvas.isEditable && !table.stub) {
      canvas.renamingTableId = table.id;
    }
  }

  function selectText(input: HTMLInputElement) {
    isCancelled = false;
    input.focus();
    input.select();
  }

  function finishRename(input: HTMLInputElement) {
    if (canvas.renamingTableId !== table.id) {
      return;
    }
    canvas.renamingTableId = null;
    if (!isCancelled && input.value !== table.name) {
      void canvas.callbacks.renameTable(table.id, input.value);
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

<!-- Double-click is the pointer shortcut; the inspector and the Tables list rename by keyboard. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="table-header flex items-center gap-2 border-t-[3px] border-t-(--table-color) bg-[color-mix(in_oklab,var(--table-color)_12%,var(--card))] px-3 {isRounded
    ? 'rounded-lg'
    : 'rounded-t-lg border-b'}"
  style="height: {tableHeaderHeight}px;"
  ondblclick={startRename}
>
  {#if isRenaming}
    <input
      {@attach selectText}
      class="nodrag nopan nowheel h-6 min-w-0 flex-1 rounded border border-blueprint bg-background px-1 font-mono text-[12px] font-semibold text-foreground focus-visible:outline-none"
      value={table.name}
      spellcheck="false"
      aria-label={messages.canvas.renameTable(table.name)}
      onkeydown={handleKeydown}
      onblur={(event) => finishRename(event.currentTarget)}
    />
  {:else}
    <span class="truncate font-semibold text-foreground" data-testid="table-name">{table.name}</span
    >
    {#if table.has_comment}
      <span class="ml-auto flex shrink-0" title={messages.canvas.hasComment}>
        <MessageSquareIcon aria-hidden="true" class="size-3 text-muted-foreground" />
      </span>
    {/if}
  {/if}
</div>
