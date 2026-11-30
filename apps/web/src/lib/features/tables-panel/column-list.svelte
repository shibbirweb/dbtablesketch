<script lang="ts">
  // The columns of a table open in the Tables list: key, name, type and `?` when nullable.
  // Clicking a column highlights it here and on the canvas (CO-17).
  import KeyRoundIcon from "@lucide/svelte/icons/key-round";
  import type { Table } from "@dbtablesketch/core-protocol";

  import { messages } from "#lib/i18n/en.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";

  import { formatColumnType } from "./column-types.ts";

  let { table }: { table: Table } = $props();

  const selection = useSelectionState();
</script>

<ul class="space-y-px pr-2 pl-3" aria-label={messages.columnsOf(table.name)}>
  {#each table.columns as column (column.id)}
    {@const isSelected = selection.selectedColumnId === column.id}
    <li>
      <button
        type="button"
        class="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left font-mono text-[12.5px] hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none aria-pressed:bg-blueprint-soft"
        aria-pressed={isSelected}
        data-column-item={column.id}
        onclick={() => selection.selectColumn(table.id, column.id)}
      >
        <span class="flex w-3.5 shrink-0 justify-center">
          {#if column.primary_key}
            <KeyRoundIcon aria-label={messages.canvas.primaryKey} class="size-3 text-key" />
          {/if}
        </span>
        <span class="min-w-0 flex-1 truncate">{column.name}</span>
        <span class="shrink-0 text-muted-foreground">
          {formatColumnType(column.type)}{#if column.nullable}<span class="text-warning">?</span
            >{/if}
        </span>
      </button>
    </li>
  {/each}
</ul>
