<script lang="ts">
  // A table on the canvas at the full level of detail (11-ui-architecture.md, Nodes): a coloured
  // header with the name, then one row per column with its key, name, type and markers.
  import KeyRoundIcon from "@lucide/svelte/icons/key-round";
  import LinkIcon from "@lucide/svelte/icons/link";
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";

  import type { SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { columnRowHeight, tableHeaderHeight } from "./table-geometry.ts";

  type Props = {
    table: SampleTable;
    relationshipCount: number;
    isSelected: boolean;
    onSelect: (tableId: string) => void;
  };

  let { table, relationshipCount, isSelected, onSelect }: Props = $props();
  const corners = ["-left-1 -top-1", "-right-1 -top-1", "-left-1 -bottom-1", "-right-1 -bottom-1"];
</script>

<button
  type="button"
  data-table-node={table.id}
  aria-pressed={isSelected}
  onclick={(event) => {
    event.stopPropagation();
    onSelect(table.id);
  }}
  class="group absolute rounded-lg border bg-card text-left font-mono text-[12px] shadow-sm transition-shadow hover:shadow-md aria-pressed:border-blueprint aria-pressed:ring-2 aria-pressed:ring-blueprint/25"
  style="left: {table.x}px; top: {table.y}px; width: {table.width}px; --table-color: var(--table-{table.color});"
>
  <span
    class="flex items-center gap-2 rounded-t-lg border-b border-t-[3px] border-t-(--table-color) bg-[color-mix(in_oklab,var(--table-color)_12%,var(--card))] px-3"
    style="height: {tableHeaderHeight}px;"
  >
    <span aria-hidden="true" class="font-semibold text-foreground">{table.name}</span>
    <span class="sr-only">
      {messages.tableNodeLabel(table.name, table.columns.length, relationshipCount)}
    </span>
    {#if table.comment}
      <MessageSquareIcon aria-hidden="true" class="ml-auto size-3 text-muted-foreground" />
    {/if}
  </span>
  {#each table.columns as column, index (column.name)}
    <span
      aria-hidden="true"
      class="flex items-center gap-2 px-3 {index % 2 === 1 ? 'bg-row-alternate' : ''} {index ===
      table.columns.length - 1
        ? 'rounded-b-lg'
        : ''}"
      style="height: {columnRowHeight}px;"
    >
      <span class="flex w-3.5 shrink-0 justify-center">
        {#if column.key === "primary"}
          <KeyRoundIcon aria-hidden="true" class="size-3 text-key" />
        {:else if column.key === "foreign"}
          <LinkIcon aria-hidden="true" class="size-3 text-blueprint" />
        {/if}
      </span>
      <span class="truncate text-foreground">{column.name}</span>
      {#if column.hasComment}
        <MessageSquareIcon aria-hidden="true" class="size-3 shrink-0 text-muted-foreground" />
      {/if}
      <span class="ml-auto shrink-0 text-muted-foreground">
        {column.type}{#if column.isNullable}<span title={messages.nullable} class="text-warning"
            >?</span
          >{/if}
      </span>
    </span>
  {/each}
  {#if isSelected}
    {#each corners as corner (corner)}
      <span
        aria-hidden="true"
        class="absolute size-2 rounded-[2px] border border-blueprint bg-card {corner}"
      ></span>
    {/each}
  {/if}
</button>
