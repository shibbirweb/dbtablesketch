<script lang="ts">
  // The Tables tab of the left panel (11-ui-architecture.md, Editor layout): every table, in
  // folders by group, with a search over table and column names. The selected table opens in
  // place for editing (table-list-item.svelte). The real list is virtualized and built from the
  // light index in Phase 1.
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
  import CrosshairIcon from "@lucide/svelte/icons/crosshair";
  import FolderIcon from "@lucide/svelte/icons/folder";
  import FolderClosedIcon from "@lucide/svelte/icons/folder-closed";
  import FolderOpenIcon from "@lucide/svelte/icons/folder-open";
  import ListChevronsDownUpIcon from "@lucide/svelte/icons/list-chevrons-down-up";
  import ListChevronsUpDownIcon from "@lucide/svelte/icons/list-chevrons-up-down";
  import GripVerticalIcon from "@lucide/svelte/icons/grip-vertical";
  import SearchIcon from "@lucide/svelte/icons/search";
  import { SvelteSet } from "svelte/reactivity";

  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import type { SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import { searchedNameOf } from "#lib/features/design-preview/searched-name.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { RowReorderDrag } from "./row-reorder-drag.svelte.ts";
  import TableListItem from "./table-list-item.svelte";

  const diagram = usePreviewDiagram();
  const editor = useEditorPreviewState();
  const listToggleButton =
    "flex size-8 shrink-0 items-center justify-center rounded-md border text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
  let folderList = $state<HTMLDivElement | null>(null);
  /** Dragging a group's grip reorders the groups; the drop is one undo step. */
  const groupDrag = new RowReorderDrag(
    (groupId, toIndex) => diagram.placeGroup(groupId, toIndex),
    ":scope > [data-group-folder]",
  );
  /** Alt+arrow keys on a group's header move it one place (the keyboard way to reorder). */
  function moveGroupWithKeyboard(event: KeyboardEvent, groupId: string) {
    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) {
      return;
    }
    event.preventDefault();
    const fromIndex = diagram.groups.findIndex((group) => group.id === groupId);
    diagram.placeGroup(groupId, fromIndex + (event.key === "ArrowUp" ? -1 : 1));
  }
  const closedGroupIds = new SvelteSet<string>();

  function matchesSearch(table: SampleTable, search: string): boolean {
    return (
      search === "" ||
      searchedNameOf(diagram, table, search).includes(search) ||
      table.columns.some((column) => column.name.toLowerCase().includes(search))
    );
  }

  const folders = $derived.by(() => {
    const search = editor.tableSearchText.trim().toLowerCase();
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

  // A table double-clicked on the canvas: its group opens, so the open table shows (feature 15).
  $effect(() => {
    const request = editor.revealRequest;
    const groupId = request ? diagram.table(request.tableId)?.groupId : undefined;
    if (groupId) {
      closedGroupIds.delete(groupId);
    }
  });

  /** Expand all tables: every closed table lists its columns, read-only (feature 11). */
  let isEveryTableExpanded = $state(false);
  const isAnyFolderOpen = $derived(
    folders.groupFolders.some((folder) => !closedGroupIds.has(folder.id)),
  );

  function toggleAllFolders() {
    if (isAnyFolderOpen) {
      for (const folder of folders.groupFolders) {
        closedGroupIds.add(folder.id);
      }
    } else {
      closedGroupIds.clear();
    }
  }

  function toggleAllTables() {
    isEveryTableExpanded = !isEveryTableExpanded;
    if (!isEveryTableExpanded && editor.openTableId) {
      editor.openTableId = null;
    }
  }

  function toggleFolder(groupId: string) {
    if (closedGroupIds.has(groupId)) {
      closedGroupIds.delete(groupId);
    } else {
      closedGroupIds.add(groupId);
    }
  }
</script>

<div class="flex h-full min-h-0 flex-col">
  <div class="flex items-center gap-1 border-b p-2">
    <label class="relative block min-w-0 flex-1">
      <span class="sr-only">{messages.searchTables}</span>
      <SearchIcon
        aria-hidden="true"
        class="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
      <input
        id="tables-search"
        type="search"
        bind:value={editor.tableSearchText}
        placeholder={messages.searchTables}
        class="h-8 w-full rounded-md border bg-background pr-2 pl-8 text-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      />
    </label>
    {#if folders.groupFolders.length > 0}
      <button
        type="button"
        class={listToggleButton}
        aria-label={isAnyFolderOpen ? messages.collapseAllGroups : messages.expandAllGroups}
        title={isAnyFolderOpen ? messages.collapseAllGroups : messages.expandAllGroups}
        onclick={toggleAllFolders}
      >
        {#if isAnyFolderOpen}
          <FolderClosedIcon aria-hidden="true" class="size-4" />
        {:else}
          <FolderOpenIcon aria-hidden="true" class="size-4" />
        {/if}
      </button>
    {/if}
    <button
      type="button"
      class={listToggleButton}
      aria-label={isEveryTableExpanded ? messages.collapseAllTables : messages.expandAllTables}
      title={isEveryTableExpanded ? messages.collapseAllTables : messages.expandAllTables}
      onclick={toggleAllTables}
    >
      {#if isEveryTableExpanded}
        <ListChevronsDownUpIcon aria-hidden="true" class="size-4" />
      {:else}
        <ListChevronsUpDownIcon aria-hidden="true" class="size-4" />
      {/if}
    </button>
  </div>

  <div class="relative min-h-0 flex-1 overflow-y-auto pb-6" bind:this={folderList}>
    {#each folders.groupFolders as folder, folderIndex (folder.id)}
      {@const isFolderOpen = editor.tableSearchText.trim() !== "" || !closedGroupIds.has(folder.id)}
      {@const isDragged = groupDrag.rowId === folder.id}
      <section
        data-group-folder={folder.id}
        aria-label={messages.groupLabel(folder.name, folder.tables.length)}
        class={isDragged ? "relative z-20 bg-card opacity-90 shadow-lg" : ""}
        style={isDragged ? `transform: translateY(${groupDrag.offsetY}px);` : ""}
      >
        <div
          class="group/folder sticky top-0 z-10 flex items-center border-b bg-card/95 backdrop-blur hover:bg-accent"
        >
          <!-- Pointer-only grip; Alt+arrow keys on the header are the keyboard way. -->
          <span
            aria-hidden="true"
            data-group-grip={folder.id}
            title={messages.reorderGroupHint}
            class="flex cursor-grab items-center self-stretch pl-1 text-muted-foreground opacity-0 group-hover/folder:opacity-100 active:cursor-grabbing"
            onpointerdown={(event) => {
              if (folderList && editor.tableSearchText.trim() === "") {
                groupDrag.start(event, folderList, folder.id, folderIndex);
              }
            }}
          >
            <GripVerticalIcon class="size-3.5" />
          </span>
          <button
            type="button"
            aria-expanded={isFolderOpen}
            aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
            class="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 pr-1 pl-1 text-left focus-visible:bg-accent focus-visible:outline-none"
            onclick={() => toggleFolder(folder.id)}
            onkeydown={(event) => moveGroupWithKeyboard(event, folder.id)}
          >
            <ChevronRightIcon
              aria-hidden="true"
              class="size-3.5 shrink-0 text-muted-foreground transition-transform {isFolderOpen
                ? 'rotate-90'
                : ''}"
            />
            <FolderIcon
              aria-hidden="true"
              class="size-3.5 shrink-0"
              style="color: var(--table-{folder.color});"
            />
            <span class="flex-1 truncate text-xs font-semibold tracking-wide uppercase">
              {folder.name}
            </span>
            <span class="font-mono text-[11px] text-muted-foreground">{folder.tables.length}</span>
          </button>
          <button
            type="button"
            aria-label={messages.locateGroup(folder.name)}
            title={messages.locateGroup(folder.name)}
            class="mr-1 flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 group-hover/folder:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            onclick={() => editor.locateGroup(folder.id)}
          >
            <CrosshairIcon aria-hidden="true" class="size-3.5" />
          </button>
        </div>
        {#if isFolderOpen}
          <ul class="divide-y divide-border/60">
            {#each folder.tables as table (table.id)}
              <TableListItem {table} showsColumns={isEveryTableExpanded} />
            {/each}
          </ul>
        {/if}
      </section>
    {/each}

    {#if groupDrag.rowId}
      <span
        aria-hidden="true"
        class="pointer-events-none absolute inset-x-2 z-30 h-0.5 rounded-full bg-blueprint"
        style="top: {groupDrag.indicatorTop}px;"
      ></span>
    {/if}

    {#if folders.ungroupedTables.length > 0}
      <ul class="divide-y divide-border/60" aria-label={messages.ungroupedTables}>
        {#each folders.ungroupedTables as table (table.id)}
          <TableListItem {table} showsColumns={isEveryTableExpanded} />
        {/each}
      </ul>
    {/if}

    {#if hasNoMatch}
      <p class="px-2 py-6 text-center text-sm text-muted-foreground">{messages.noTablesMatch}</p>
    {/if}
  </div>
</div>
