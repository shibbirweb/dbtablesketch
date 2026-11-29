<script lang="ts">
  // The Tables tab of the left panel (11-ui-architecture.md, Editor layout): every table, in
  // folders by group, with a search over table and column names. The selected table opens in
  // place for editing (table-list-item.svelte). The real list is virtualized and built from the
  // light index in Phase 1.
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
  import FolderIcon from "@lucide/svelte/icons/folder";
  import SearchIcon from "@lucide/svelte/icons/search";
  import { SvelteSet } from "svelte/reactivity";

  import { usePreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import { sampleColumnTypes } from "#lib/features/design-preview/sample-schema.ts";
  import type { SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  import TableListItem from "./table-list-item.svelte";

  const diagram = usePreviewDiagram();
  let searchText = $state("");
  const closedGroupIds = new SvelteSet<string>();

  function matchesSearch(table: SampleTable, search: string): boolean {
    return (
      search === "" ||
      table.name.toLowerCase().includes(search) ||
      table.columns.some((column) => column.name.toLowerCase().includes(search))
    );
  }

  const folders = $derived.by(() => {
    const search = searchText.trim().toLowerCase();
    const matchingTables = diagram.tables.filter((table) => matchesSearch(table, search));
    const groupFolders = diagram.groups.map((group) => ({
      id: group.id,
      name: group.name,
      color: group.color,
      tables: matchingTables.filter((table) => table.groupId === group.id),
    }));
    const ungroupedTables = matchingTables.filter(
      (table) => !diagram.groups.some((group) => group.id === table.groupId),
    );
    return {
      groupFolders: groupFolders.filter((folder) => folder.tables.length > 0),
      ungroupedTables,
    };
  });

  const hasNoMatch = $derived(
    folders.groupFolders.length === 0 && folders.ungroupedTables.length === 0,
  );

  function toggleFolder(groupId: string) {
    if (closedGroupIds.has(groupId)) {
      closedGroupIds.delete(groupId);
    } else {
      closedGroupIds.add(groupId);
    }
  }
</script>

<datalist id="column-type-suggestions">
  {#each sampleColumnTypes as columnType (columnType)}
    <option value={columnType}></option>
  {/each}
</datalist>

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

  <div class="min-h-0 flex-1 overflow-y-auto pb-6">
    {#each folders.groupFolders as folder (folder.id)}
      {@const isFolderOpen = searchText.trim() !== "" || !closedGroupIds.has(folder.id)}
      <section aria-label={messages.groupLabel(folder.name, folder.tables.length)}>
        <button
          type="button"
          aria-expanded={isFolderOpen}
          class="sticky top-0 z-10 flex w-full items-center gap-1.5 border-b bg-card/95 px-2 py-1.5 text-left backdrop-blur hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
          onclick={() => toggleFolder(folder.id)}
        >
          <ChevronRightIcon
            aria-hidden="true"
            class="size-3.5 text-muted-foreground transition-transform {isFolderOpen
              ? 'rotate-90'
              : ''}"
          />
          <FolderIcon
            aria-hidden="true"
            class="size-3.5"
            style="color: var(--table-{folder.color});"
          />
          <span class="flex-1 truncate text-xs font-semibold tracking-wide uppercase">
            {folder.name}
          </span>
          <span class="font-mono text-[11px] text-muted-foreground">{folder.tables.length}</span>
        </button>
        {#if isFolderOpen}
          <ul class="divide-y divide-border/60">
            {#each folder.tables as table (table.id)}
              <TableListItem {table} />
            {/each}
          </ul>
        {/if}
      </section>
    {/each}

    {#if folders.ungroupedTables.length > 0}
      <ul class="divide-y divide-border/60" aria-label={messages.ungroupedTables}>
        {#each folders.ungroupedTables as table (table.id)}
          <TableListItem {table} />
        {/each}
      </ul>
    {/if}

    {#if hasNoMatch}
      <p class="px-2 py-6 text-center text-sm text-muted-foreground">{messages.noTablesMatch}</p>
    {/if}
  </div>
</div>
