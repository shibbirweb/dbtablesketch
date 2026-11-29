<script lang="ts">
  // The Tables tab of the left panel (11-ui-architecture.md, Editor layout): every table with a
  // search box. Clicking a table selects it and locates it on the canvas (NV-02); the real list is
  // virtualized and built from the light index in Phase 1.
  import CrosshairIcon from "@lucide/svelte/icons/crosshair";
  import SearchIcon from "@lucide/svelte/icons/search";

  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import type { SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  let { tables }: { tables: SampleTable[] } = $props();

  const editor = useEditorPreviewState();
  let searchText = $state("");

  const matchingTables = $derived.by(() => {
    const search = searchText.trim().toLowerCase();
    if (search === "") {
      return tables;
    }
    return tables.filter(
      (table) =>
        table.name.toLowerCase().includes(search) ||
        table.columns.some((column) => column.name.toLowerCase().includes(search)),
    );
  });
</script>

<div class="flex h-full min-h-0 flex-col">
  <div class="border-b p-2">
    <label class="relative block">
      <span class="sr-only">{messages.searchTables}</span>
      <SearchIcon
        aria-hidden="true"
        class="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
      <input
        id="tables-search"
        type="search"
        bind:value={searchText}
        placeholder={messages.searchTables}
        class="h-8 w-full rounded-md border bg-background pr-2 pl-8 text-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      />
    </label>
  </div>

  <ul class="min-h-0 flex-1 overflow-y-auto p-1.5" aria-label={messages.tablesTab}>
    {#each matchingTables as table (table.id)}
      {@const isSelected = editor.selectedTableId === table.id}
      <li>
        <button
          type="button"
          aria-current={isSelected ? "true" : undefined}
          onclick={() => editor.locateTable(table.id)}
          ondblclick={() => editor.showLeftPanelTab("inspector")}
          class="group flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-accent aria-[current=true]:bg-blueprint-soft"
        >
          <span
            aria-hidden="true"
            class="size-2.5 shrink-0 rounded-[3px]"
            style="background: var(--table-{table.color});"
          ></span>
          <span class="min-w-0 flex-1 truncate font-mono text-[13px] text-foreground"
            >{table.name}</span
          >
          <span class="font-mono text-xs text-muted-foreground">
            {messages.columnCount(table.columns.length)}
          </span>
          <CrosshairIcon
            aria-hidden="true"
            class="size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
          />
          <span class="sr-only">{messages.locateTable(table.name)}</span>
        </button>
      </li>
    {:else}
      <li class="px-2 py-6 text-center text-sm text-muted-foreground">{messages.noTablesMatch}</li>
    {/each}
  </ul>
</div>
