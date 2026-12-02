<script lang="ts">
  // A table in the Tables list. Closed, it shows its name; clicking it selects the table, opens
  // it here and brings it into view. Open, it shows its columns (TB-10.1), a pencil to rename it
  // (TB-03.1) and a menu with its settings, Duplicate (TB-06) and Delete (TB-07). A new table's
  // name field takes focus with the name selected (TB-02.2).
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";
  import CopyIcon from "@lucide/svelte/icons/copy";
  import EllipsisVerticalIcon from "@lucide/svelte/icons/ellipsis-vertical";
  import PencilIcon from "@lucide/svelte/icons/pencil";
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import type { Id } from "@dbtablesketch/core-protocol";
  import { tick } from "svelte";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { useTableActions } from "#lib/commands/table-actions.svelte.ts";
  import { tableColorStyle } from "#lib/features/canvas/table-colors.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { useTableDetails } from "#lib/state/table-details.svelte.ts";
  import { useViewportState } from "#lib/state/viewport-state.svelte.ts";

  import { useIndexActions } from "#lib/commands/index-actions.svelte.ts";

  import ColumnList from "./column-list.svelte";
  import IndexList from "./index-list.svelte";
  import { useExpandedTables } from "./expanded-tables.svelte.ts";

  let { tableId, tableName }: { tableId: Id; tableName: string } = $props();

  const actions = useTableActions();
  const indexActions = useIndexActions();
  const details = useTableDetails();
  const expandedTables = useExpandedTables();
  const index = useDiagramIndex();
  const layout = useLayoutState();
  const selection = useSelectionState();
  const viewport = useViewportState();

  const isExpanded = $derived(expandedTables.isExpanded(tableId));
  const isSelected = $derived(selection.isSelected(tableId));
  const table = $derived(isExpanded ? details.table(tableId) : undefined);
  let itemElement = $state<HTMLLIElement | null>(null);
  let nameField = $state<HTMLInputElement | null>(null);
  let isRenaming = $state(false);
  let isRenameCancelled = false;

  // A table selected on the canvas opens here and scrolls into view. With several selected,
  // none opens, as in the design preview (the Inspector lists them), so a lasso over thousands
  // of tables lays out no list. Each item reads its own flags, so a selection change runs only
  // the items it changed (PF-01.5).
  $effect(() => {
    if (selection.isOnlySelected(tableId)) {
      expandedTables.expand(tableId);
      itemElement?.scrollIntoView({ block: "nearest" });
    }
  });

  // Add index (Ctrl/Cmd+') opens the new index row here (IX-04.1).
  $effect(() => {
    if (indexActions.draftTableId === tableId) {
      expandedTables.expand(tableId);
    }
  });

  $effect(() => {
    if (actions.tableNameToFocus === tableId) {
      actions.tableNameToFocus = null;
      void startRenaming();
    }
  });

  async function startRenaming() {
    expandedTables.expand(tableId);
    isRenaming = true;
    isRenameCancelled = false;
    await tick();
    nameField?.focus();
    nameField?.select();
  }

  function finishRenaming(input: HTMLInputElement) {
    if (!isRenaming) {
      return;
    }
    isRenaming = false;
    if (!isRenameCancelled) {
      void actions.renameTable(tableId, input.value);
    }
  }

  /** Selects the table, opens it here and brings it into view. */
  function openTable() {
    selection.select(tableId);
    expandedTables.expand(tableId);
    const entry = index.get(tableId);
    if (entry) {
      viewport.centerOn(entry);
    }
  }

  const iconButton =
    "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40";
</script>

<li
  bind:this={itemElement}
  class="relative {isSelected ? 'bg-blueprint-soft/40' : ''}"
  data-table-item={tableId}
  aria-current={isSelected ? "true" : undefined}
>
  {#if table}
    <span
      aria-hidden="true"
      class="absolute inset-y-0 left-0 w-[3px] rounded-r"
      style="background: {tableColorStyle(table.color)};"
    ></span>
  {/if}

  {#if !isExpanded}
    <button
      type="button"
      onclick={openTable}
      aria-expanded="false"
      class="group flex w-full items-center gap-1.5 py-2 pr-3 pl-3 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
    >
      <ChevronRightIcon aria-hidden="true" class="size-3.5 shrink-0 text-muted-foreground" />
      <span class="min-w-0 flex-1 truncate font-mono text-[13px] text-foreground">{tableName}</span>
      <span class="sr-only">, {messages.openTableHint}</span>
    </button>
  {:else}
    <section class="pb-3" aria-label={messages.editTable(tableName)}>
      <div class="flex items-center gap-1 py-1.5 pr-2 pl-3">
        {#if isRenaming}
          <input
            bind:this={nameField}
            aria-label={messages.tableName}
            value={tableName}
            spellcheck="false"
            class="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 font-mono text-sm font-semibold focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none"
            onkeydown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                finishRenaming(event.currentTarget);
              } else if (event.key === "Escape") {
                event.preventDefault();
                isRenameCancelled = true;
                isRenaming = false;
              }
            }}
            onblur={(event) => finishRenaming(event.currentTarget)}
          />
        {:else}
          <button
            type="button"
            class="flex min-w-0 flex-1 items-center gap-1.5 rounded-md py-1 text-left focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
            aria-expanded="true"
            onclick={() => expandedTables.collapse(tableId)}
          >
            <ChevronDownIcon aria-hidden="true" class="size-3.5 shrink-0 text-muted-foreground" />
            <span class="truncate font-mono text-sm font-semibold text-foreground">{tableName}</span
            >
          </button>
          <button
            type="button"
            class={iconButton}
            aria-label={messages.renameTable(tableName)}
            title="{messages.renameTable(tableName)} (F2)"
            disabled={!actions.isEditable}
            onclick={startRenaming}
          >
            <PencilIcon aria-hidden="true" class="size-3.5" />
          </button>
        {/if}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger class={iconButton} aria-label={messages.tableMoreOf(tableName)}>
            <EllipsisVerticalIcon aria-hidden="true" class="size-4" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Content class="w-56" align="end">
            <DropdownMenu.Item
              onSelect={() => {
                selection.select(tableId);
                layout.showLeftPanelTab("inspector");
              }}
            >
              <SlidersHorizontalIcon aria-hidden="true" />{messages.tableSettings}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              disabled={!actions.isEditable}
              onSelect={() => void actions.duplicateTable(tableId)}
            >
              <CopyIcon aria-hidden="true" />{messages.tableEditing.duplicate}
            </DropdownMenu.Item>
            <DropdownMenu.Separator />
            <DropdownMenu.Item
              variant="destructive"
              disabled={!actions.isEditable}
              onSelect={() => void actions.deleteTables([tableId])}
            >
              <Trash2Icon aria-hidden="true" />{messages.deleteTable}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      </div>

      {#if table}
        <ColumnList {table} />
        <IndexList {table} />
      {/if}
    </section>
  {/if}
</li>
