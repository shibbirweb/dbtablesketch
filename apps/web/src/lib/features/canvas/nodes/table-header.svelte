<script lang="ts">
  // A table's colored header, as the design preview draws it (CV-19): its name, and a comment
  // icon with the comment as its tooltip unless the comment shows under the header, or the
  // column count when the table is collapsed. Double-clicking it opens the name for editing with
  // the text selected (CV-13.1); Enter or leaving the field saves it as one undo step and Escape
  // cancels (CV-13.2). Shared by the full, keys and collapsed table nodes.
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";
  import type { TableRender } from "@dbtablesketch/core-protocol";

  import { messages } from "#lib/i18n/en.ts";

  import { tableHeaderHeight } from "../canvas-geometry.ts";
  import { useCanvasState } from "../canvas-state.svelte.ts";

  type Props = {
    table: TableRender;
    /** A collapsed table is its header alone: rounded all round, with the column count. */
    isCollapsed?: boolean;
    /** The table comment is drawn under the header (Show comments), so no icon here. */
    isCommentShownBelow?: boolean;
  };

  let { table, isCollapsed = false, isCommentShownBelow = false }: Props = $props();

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
  class="table-header flex items-center gap-2 border-t-[3px] border-t-(--table-color) bg-[color-mix(in_oklab,var(--table-color)_12%,var(--card))] px-3 {isCollapsed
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
    {#if table.has_comment && !isCommentShownBelow && !isCollapsed}
      <span class="ml-auto flex shrink-0" title={table.comment}>
        <MessageSquareIcon aria-hidden="true" class="size-3 text-muted-foreground" />
      </span>
    {/if}
    {#if isCollapsed}
      <span class="ml-auto shrink-0 text-[11px] text-muted-foreground" data-collapsed-count>
        {messages.columnCount(table.column_count)}
      </span>
    {/if}
  {/if}
</div>
