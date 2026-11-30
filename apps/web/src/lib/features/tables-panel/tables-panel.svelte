<script lang="ts">
  // The Tables tab of the left panel (11-ui-architecture.md, Editor layout): every table from the
  // light index, so tables outside the view are listed too, with a search over table and column
  // names through the core's `search`. A table opens in place to show and edit its columns, and
  // stays open per diagram (TB-10.1); the selected one is highlighted.
  import SearchIcon from "@lucide/svelte/icons/search";
  import type { Id } from "@dbtablesketch/core-protocol";

  import { messages } from "#lib/i18n/en.ts";
  import { useCoreSession } from "#lib/state/core-session.svelte.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";

  import TableListItem from "./table-list-item.svelte";

  const session = useCoreSession();
  const index = useDiagramIndex();
  let searchText = $state("");
  /** Table ids matching the search (a table or one of its columns), best first; null: no search. */
  let matchingTableIds = $state.raw<Id[] | null>(null);
  let searchTimer: ReturnType<typeof setTimeout> | null = null;
  let searchSequence = 0;

  $effect(() => {
    const query = searchText.trim();
    // The index changing (a rename) runs the search again.
    void index.entries;
    if (searchTimer) {
      clearTimeout(searchTimer);
    }
    if (query === "") {
      matchingTableIds = null;
      return;
    }
    const sequence = ++searchSequence;
    searchTimer = setTimeout(async () => {
      const matches = await session.search(query, 200).catch(() => []);
      if (sequence === searchSequence) {
        matchingTableIds = [...new Set(matches.map((match) => match.table_id))];
      }
    }, 120);
  });

  const listedTables = $derived.by(() => {
    if (matchingTableIds === null) {
      return index.tables;
    }
    return matchingTableIds
      .map((tableId) => index.get(tableId))
      .filter((entry) => entry !== undefined);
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

  <div class="min-h-0 flex-1 overflow-y-auto pb-6">
    {#if listedTables.length > 0}
      <ul class="divide-y divide-border/60" aria-label={messages.tablesTab}>
        {#each listedTables as entry (entry.id)}
          <TableListItem tableId={entry.id} tableName={entry.name} />
        {/each}
      </ul>
    {:else if matchingTableIds !== null}
      <p class="px-2 py-6 text-center text-sm text-muted-foreground">{messages.noTablesMatch}</p>
    {:else}
      <p class="px-3 py-6 text-center text-sm text-muted-foreground">
        {messages.tablesPanel.noTables}
      </p>
    {/if}
  </div>
</div>
