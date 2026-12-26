<script lang="ts">
  // The Tables tab of the left panel (11-ui-architecture.md, Editor layout), as the design
  // preview lists it: every table from the light index, in folders by group (GR-10), then the
  // tables in no group, with a search over table and column names through the core's `search`.
  // A folder's header shows its folder icon in the group's color, its name and table count; it
  // opens and closes the folder, its grip (or Alt+Up/Down on the header) reorders the groups, and
  // its target button selects the group and centers it on the canvas (NV-02.2). Beside the search,
  // buttons close or open every folder and show or hide every table's columns (TB-10.2).
  //
  // The list is virtualized (PF-01.3): only the rows in view and a few around them are in the
  // page, so 5,000 tables keep fewer than 100 rows there. Rows are grouped back into folder
  // sections as the preview draws them, so they look the same; a folder whose header has scrolled
  // above the drawn rows still draws it, pinned at the top while its tables are in view.
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
  import CrosshairIcon from "@lucide/svelte/icons/crosshair";
  import FolderClosedIcon from "@lucide/svelte/icons/folder-closed";
  import FolderIcon from "@lucide/svelte/icons/folder";
  import FolderOpenIcon from "@lucide/svelte/icons/folder-open";
  import GripVerticalIcon from "@lucide/svelte/icons/grip-vertical";
  import ListChevronsDownUpIcon from "@lucide/svelte/icons/list-chevrons-down-up";
  import ListChevronsUpDownIcon from "@lucide/svelte/icons/list-chevrons-up-down";
  import SearchIcon from "@lucide/svelte/icons/search";
  import type { Id } from "@dbtablesketch/core-protocol";
  import { onDestroy, tick, untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";

  import { useNoteAndGroupActions } from "#lib/commands/note-and-group-actions.ts";
  import { tableColorStyle } from "#lib/features/canvas/table-colors.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { afterFrame } from "#lib/state/after-frame.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { useTableSearch } from "#lib/state/table-search.svelte.ts";
  import { useViewportState } from "#lib/state/viewport-state.svelte.ts";

  import { useExpandedTables } from "./expanded-tables.svelte.ts";
  import { GroupReorderDrag, type FolderBounds } from "./group-reorder-drag.svelte.ts";
  import {
    buildListRows,
    estimatedRowHeights,
    groupRowOf,
    rowOffsets,
    middleRows,
    visibleRows,
    type GroupRow,
    type ListRow,
    type TableRow,
  } from "./table-list-rows.ts";
  import TableListItem from "./table-list-item.svelte";

  const index = useDiagramIndex();
  const selection = useSelectionState();
  const viewport = useViewportState();
  const expandedTables = useExpandedTables();
  const notesAndGroups = useNoteAndGroupActions();

  const listToggleButton =
    "flex size-8 shrink-0 items-center justify-center rounded-md border text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
  /** Rows drawn above and below the ones in view. */
  const overscanRows = 8;

  const tableSearch = useTableSearch();
  const isSearching = $derived(tableSearch.isSearching);

  /** Folders closed in this list (not saved, as in the preview). */
  const closedGroupIds = new SvelteSet<Id>();
  /** Show every table's columns, read-only (TB-10.2). */
  let isEveryTableExpanded = $state(false);

  const rows = $derived(
    buildListRows(
      index.groups,
      index.tables,
      isSearching ? (tableSearch.matchingTableIds ?? new Set()) : null,
      closedGroupIds,
    ),
  );
  const groupRows = $derived(rows.filter((row): row is GroupRow => row.kind === "group"));
  const isAnyFolderOpen = $derived(groupRows.some((row) => !closedGroupIds.has(row.group.id)));

  function toggleAllFolders() {
    if (isAnyFolderOpen) {
      for (const row of groupRows) {
        closedGroupIds.add(row.group.id);
      }
    } else {
      closedGroupIds.clear();
    }
  }

  function toggleAllTables() {
    isEveryTableExpanded = !isEveryTableExpanded;
    if (!isEveryTableExpanded) {
      expandedTables.collapseAll();
    }
  }

  function toggleFolder(groupId: Id) {
    if (closedGroupIds.has(groupId)) {
      closedGroupIds.delete(groupId);
    } else {
      closedGroupIds.add(groupId);
    }
  }

  // --- The virtual window ---

  let scroller = $state<HTMLDivElement | null>(null);
  let scrollTop = $state(0);
  let viewHeight = $state(0);
  /** Measured row heights by row key; `heightsVersion` says when they changed. */
  // Not reactive itself: `heightsVersion` is.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const measuredHeights = new Map<string, number>();
  let heightsVersion = $state(0);
  /** The last height measured for a closed table, the estimate for rows not drawn yet. */
  let closedTableHeight: number = estimatedRowHeights.table;

  function heightOf(row: ListRow): number {
    const measured = measuredHeights.get(row.key);
    if (measured !== undefined) {
      return measured;
    }
    return row.kind === "group" ? estimatedRowHeights.group : closedTableHeight;
  }

  const offsets = $derived.by(() => {
    void heightsVersion;
    return rowOffsets(rows, heightOf);
  });
  /** Rows added in each frame after the list went to a far place (CM-03.6). */
  const rowsPerStep = 4;
  /** How many rows may be drawn now; all in view but for the first frames at a far place. */
  let rowLimit = $state(Infinity);
  const rangeInView = $derived(visibleRows(offsets, scrollTop, viewHeight, overscanRows));
  const drawnRange = $derived(middleRows(rangeInView, rowLimit));

  $effect(() => {
    if (rowLimit === Infinity) {
      return;
    }
    return afterFrame(() => {
      const nextLimit = rowLimit + rowsPerStep;
      rowLimit = nextLimit < rangeInView.end - rangeInView.start ? nextLimit : Infinity;
    });
  });

  function followScroll(nextScrollTop: number): void {
    const next = visibleRows(offsets, nextScrollTop, viewHeight, overscanRows);
    if (next.start >= rangeInView.end || next.end <= rangeInView.start) {
      rowLimit = rowsPerStep;
    }
    scrollTop = nextScrollTop;
  }

  /** The rows drawn, in folder blocks as the preview draws them, with the spacer above. */
  const drawn = $derived.by(() => {
    const { start, end } = drawnRange;
    const drawnRows: ListRow[] = [];
    let spaceAbove = offsets[start] ?? 0;
    // A folder whose header is above the drawn rows still draws it, pinned while its tables show.
    const headerPosition = groupRowOf(rows, start);
    if (headerPosition !== null && headerPosition < start) {
      const header = rows[headerPosition]!;
      drawnRows.push(header);
      spaceAbove -= heightOf(header);
    }
    drawnRows.push(...rows.slice(start, end));
    const blocks: { key: string; group: GroupRow | null; tables: TableRow[] }[] = [];
    for (const row of drawnRows) {
      if (row.kind === "group") {
        blocks.push({ key: row.key, group: row, tables: [] });
        continue;
      }
      const last = blocks.at(-1);
      const lastGroupId = last?.group?.group.id ?? null;
      if (last && lastGroupId === row.groupId && (row.groupId !== null || last.group === null)) {
        last.tables.push(row);
      } else {
        blocks.push({ key: `block:${row.key}`, group: null, tables: [row] });
      }
    }
    const total = offsets.at(-1) ?? 0;
    return {
      blocks,
      spaceAbove: Math.max(0, spaceAbove),
      spaceBelow: Math.max(0, total - (offsets[end] ?? total)),
    };
  });

  const rowObserver =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          let hasChanged = false;
          for (const entry of entries) {
            const element = entry.target as HTMLElement;
            const key = element.dataset.rowKey;
            if (!key) {
              continue;
            }
            const height = element.getBoundingClientRect().height;
            // A hidden list (the Inspector tab shown) measures 0: keep the last real height, or
            // the window would grow to draw ever more rows nobody sees (PF-01.5).
            if (height === 0) {
              continue;
            }
            if (measuredHeights.get(key) !== height) {
              measuredHeights.set(key, height);
              hasChanged = true;
            }
            if (element.dataset.rowShape === "closed-table") {
              closedTableHeight = height;
            }
          }
          if (hasChanged) {
            useMeasuredHeights();
          }
        });

  /** Lists of more rows than this use new heights in a task of their own. */
  const mostRowsOfShortList = 100;
  let heightsTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Places the rows by their new heights. In a long list that waits for the frame that measured
   * them to be drawn: at once, the rows it brings are drawn and measured in the same frame, and
   * what those bring too (CM-03.6).
   */
  function useMeasuredHeights(): void {
    if (rows.length <= mostRowsOfShortList) {
      heightsVersion += 1;
      return;
    }
    heightsTimer ??= setTimeout(() => {
      heightsTimer = undefined;
      heightsVersion += 1;
    }, 0);
  }

  onDestroy(() => {
    rowObserver?.disconnect();
    clearTimeout(heightsTimer);
  });

  /** Measures a drawn row (an attachment), so the rows not drawn keep the right space. */
  function measured(element: HTMLElement) {
    rowObserver?.observe(element);
    return () => rowObserver?.unobserve(element);
  }

  const viewObserver =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(() => {
          // Hidden, the list keeps its last view height (see above).
          if (scroller && scroller.clientHeight > 0) {
            viewHeight = scroller.clientHeight;
          }
        });

  $effect(() => {
    if (scroller) {
      if (scroller.clientHeight > 0) {
        viewHeight = scroller.clientHeight;
      }
      viewObserver?.observe(scroller);
      return () => viewObserver?.disconnect();
    }
  });

  /** Scrolls the list so a table's row is in view (block nearest), opening its folder. */
  async function scrollToTable(tableId: Id): Promise<void> {
    const groupId = index.get(tableId)?.group_id;
    if (groupId && closedGroupIds.has(groupId)) {
      closedGroupIds.delete(groupId);
    }
    await tick();
    // Where the list is scrolled to is read in the next frame: at once, it would lay out the page
    // in the middle of what else follows the selection (a jump on the canvas, CM-03.6).
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const position = rows.findIndex((row) => row.kind === "table" && row.table.id === tableId);
    if (!scroller || position < 0) {
      return;
    }
    const top = offsets[position]!;
    const bottom = offsets[position + 1]!;
    const header = groupRowOf(rows, position);
    // Below the folder header pinned at the top.
    const pinned = header === null ? 0 : heightOf(rows[header]!);
    if (top - pinned < scroller.scrollTop) {
      scroller.scrollTop = Math.max(0, top - pinned);
    } else if (bottom > scroller.scrollTop + scroller.clientHeight) {
      scroller.scrollTop = bottom - scroller.clientHeight;
    }
  }

  // A table selected alone opens here, closing the one open before, and comes into view. With
  // nothing or several selected, the open table closes, as in the design preview (the Inspector
  // lists several), so a lasso over thousands of tables opens nothing (PF-01.5).
  $effect(() => {
    const [onlyId] = selection.selectedIds;
    if (selection.selectedIds.length !== 1 || !onlyId) {
      untrack(() => expandedTables.collapseAll());
      return;
    }
    untrack(() => {
      if (index.get(onlyId)?.kind === "table") {
        expandedTables.expand(onlyId);
        void scrollToTable(onlyId);
      }
    });
  });

  // A table double-clicked on the canvas: its folder opens and the list scrolls to it (NV-02.3).
  $effect(() => {
    const request = expandedTables.revealRequest;
    if (request) {
      untrack(() => void scrollToTable(request.tableId));
    }
  });

  // --- Folder order (GR-10.1) and locate (NV-02.2) ---

  const groupDrag = new GroupReorderDrag(
    (groupId, toIndex) => void notesAndGroups.placeGroup(groupId, toIndex),
  );

  /** Each listed folder's place from the list's top: its header to its last table. */
  function folderBounds(): FolderBounds[] {
    return groupRows.map((groupRow) => {
      const start = rows.indexOf(groupRow);
      let end = start + 1;
      while (end < rows.length) {
        const row = rows[end]!;
        if (row.kind !== "table" || row.groupId === null) {
          break;
        }
        end += 1;
      }
      return { top: offsets[start]!, bottom: offsets[end]! };
    });
  }

  /** Alt+arrow keys on a folder's header move the group one place (the keyboard way). */
  function moveGroupWithKeyboard(event: KeyboardEvent, groupId: Id) {
    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) {
      return;
    }
    event.preventDefault();
    const fromIndex = index.groups.findIndex((group) => group.id === groupId);
    void notesAndGroups.placeGroup(groupId, fromIndex + (event.key === "ArrowUp" ? -1 : 1));
  }

  function locateGroup(groupId: Id) {
    selection.select(groupId);
    const region = index.groupRegionOf(groupId);
    if (region) {
      viewport.centerOn(region);
    }
  }

  const hasNoMatch = $derived(
    isSearching && tableSearch.matchingTableIds !== null && rows.length === 0,
  );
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
        bind:value={tableSearch.text}
        placeholder={messages.searchTables}
        class="h-8 w-full rounded-md border bg-background pr-2 pl-8 text-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      />
    </label>
    {#if groupRows.length > 0}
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

  <div
    bind:this={scroller}
    class="relative min-h-0 flex-1 overflow-y-auto pb-6"
    data-testid="tables-list"
    onscroll={(event) => followScroll(event.currentTarget.scrollTop)}
  >
    <div aria-hidden="true" style="height: {drawn.spaceAbove}px;"></div>
    {#each drawn.blocks as block (block.key)}
      {#if block.group}
        {@const folder = block.group}
        {@const isDragged = groupDrag.groupId === folder.group.id}
        <section
          data-group-folder={folder.group.id}
          aria-label={messages.groupLabel(folder.group.name, folder.tableCount)}
          class={isDragged ? "relative z-20 bg-card opacity-90 shadow-lg" : ""}
          style={isDragged ? `transform: translateY(${groupDrag.offsetY}px);` : ""}
        >
          <div
            {@attach measured}
            data-row-key={folder.key}
            class="group/folder sticky top-0 z-10 flex items-center border-b bg-card/95 backdrop-blur hover:bg-accent"
          >
            <!-- Pointer-only grip; Alt+arrow keys on the header are the keyboard way. -->
            <span
              aria-hidden="true"
              data-group-grip={folder.group.id}
              title={messages.reorderGroupHint}
              class="flex cursor-grab items-center self-stretch pl-1 text-muted-foreground opacity-0 group-hover/folder:opacity-100 active:cursor-grabbing"
              onpointerdown={(event) => {
                if (scroller && !isSearching && notesAndGroups.isEditable) {
                  groupDrag.start(
                    event,
                    scroller,
                    folder.group.id,
                    folder.folderIndex,
                    folderBounds(),
                  );
                }
              }}
            >
              <GripVerticalIcon class="size-3.5" />
            </span>
            <button
              type="button"
              aria-expanded={folder.isOpen}
              aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
              class="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 pr-1 pl-1 text-left focus-visible:bg-accent focus-visible:outline-none"
              onclick={() => toggleFolder(folder.group.id)}
              onkeydown={(event) => moveGroupWithKeyboard(event, folder.group.id)}
            >
              <ChevronRightIcon
                aria-hidden="true"
                class="size-3.5 shrink-0 text-muted-foreground transition-transform {folder.isOpen
                  ? 'rotate-90'
                  : ''}"
              />
              <FolderIcon
                aria-hidden="true"
                class="size-3.5 shrink-0"
                style="color: {tableColorStyle(folder.group.color)};"
              />
              <span class="flex-1 truncate text-xs font-semibold tracking-wide uppercase">
                {folder.group.name}
              </span>
              <span class="font-mono text-[11px] text-muted-foreground">{folder.tableCount}</span>
            </button>
            <button
              type="button"
              aria-label={messages.locateGroup(folder.group.name)}
              title={messages.locateGroup(folder.group.name)}
              class="mr-1 flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 group-hover/folder:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              onclick={() => locateGroup(folder.group.id)}
            >
              <CrosshairIcon aria-hidden="true" class="size-3.5" />
            </button>
          </div>
          {#if block.tables.length > 0}
            <ul class="divide-y divide-border/60">
              {#each block.tables as tableRow (tableRow.key)}
                <TableListItem
                  table={tableRow.table}
                  showsColumns={isEveryTableExpanded}
                  measure={measured}
                />
              {/each}
            </ul>
          {/if}
        </section>
      {:else}
        <ul
          class="divide-y divide-border/60"
          aria-label={block.tables[0]?.groupId === null ? messages.ungroupedTables : undefined}
        >
          {#each block.tables as tableRow (tableRow.key)}
            <TableListItem
              table={tableRow.table}
              showsColumns={isEveryTableExpanded}
              measure={measured}
            />
          {/each}
        </ul>
      {/if}
    {/each}
    <div aria-hidden="true" style="height: {drawn.spaceBelow}px;"></div>

    {#if groupDrag.groupId}
      <span
        aria-hidden="true"
        class="pointer-events-none absolute inset-x-2 z-30 h-0.5 rounded-full bg-blueprint"
        style="top: {groupDrag.indicatorTop}px;"
      ></span>
    {/if}

    {#if hasNoMatch}
      <p class="px-2 py-6 text-center text-sm text-muted-foreground">{messages.noTablesMatch}</p>
    {:else if !isSearching && index.tables.length === 0}
      <p class="px-3 py-6 text-center text-sm text-muted-foreground">
        {messages.tablesPanel.noTables}
      </p>
    {/if}
  </div>
</div>
