<script lang="ts">
  // The columns of a table open in the Tables list (CO-02): one editable row per column and Add
  // column (CO-01.1) below them. While a column is dragged by its grip, the other rows move aside
  // to open the slot where it will land (CO-13.1, CO-13.3); dropping it is one `column.move`, so
  // one undo step. The index section (IX-03.1) sits between the columns and the buttons, as in
  // the design preview. The Templates menu beside them adds common column sets (CO-21.1).
  import ListTreeIcon from "@lucide/svelte/icons/list-tree";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import type { Dialect, Id, Table } from "@dbtablesketch/core-protocol";

  import { useColumnActions } from "#lib/commands/column-actions.svelte.ts";
  import { useIndexActions } from "#lib/commands/index-actions.svelte.ts";
  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useCoreSession } from "#lib/state/core-session.svelte.ts";
  import { useTypeCatalog } from "#lib/state/type-catalog.svelte.ts";

  import ColumnRow from "./column-row.svelte";
  import ColumnTemplatesMenu from "./column-templates-menu.svelte";
  import IndexList from "./index-list.svelte";
  import { suggestedLinksByColumn } from "./link-suggestions.ts";
  import { loadCheckEditor } from "./load-check-editor.ts";
  import { RowReorderDrag } from "./row-reorder-drag.svelte.ts";

  let {
    table,
    foreignKeyColumnIds = new Set(),
    isCheckDraftOpen = $bindable(),
  }: {
    table: Table;
    /** The columns that are a line's foreign key end, marked in their name fields. */
    foreignKeyColumnIds?: ReadonlySet<Id>;
    /** Whether Add check in the table's menu opened a new check (CO-20.2). */
    isCheckDraftOpen: boolean;
  } = $props();

  const actions = useColumnActions();
  const indexActions = useIndexActions();
  const catalog = useTypeCatalog();
  const session = useCoreSession();
  /** The link the core suggests for each unlinked `<name>_id` column (RL-01.3). */
  const suggestedLinks = $derived(suggestedLinksByColumn(session.issues.warnings));
  const dialectName = $derived(
    catalog.catalog ? messages.dialectNames[catalog.catalog.dialect as Dialect] : "",
  );

  /** Rows drawn in each frame while the table opens: a row has many controls (CM-03.6). */
  const rowsPerStep = 4;
  /** The rows drawn so far; every one, also those added later, once the table is open. */
  let drawnRowCount = $state(rowsPerStep);
  $effect(() => {
    if (drawnRowCount === Infinity) {
      return;
    }
    const nextStep = requestAnimationFrame(() => {
      const nextRowCount = drawnRowCount + rowsPerStep;
      drawnRowCount = nextRowCount < table.columns.length ? nextRowCount : Infinity;
    });
    return () => cancelAnimationFrame(nextStep);
  });

  let columnList = $state<HTMLUListElement | null>(null);
  const columnDrag = new RowReorderDrag(":scope > [data-column-editor]", (columnId, toIndex) => {
    const column = table.columns.find((candidate) => candidate.id === columnId);
    if (column) {
      void actions.moveColumn(table, column, toIndex);
    }
  });
</script>

<ul
  bind:this={columnList}
  class="relative space-y-1 pr-2 pl-0.5"
  aria-label={messages.columnsOf(table.name)}
>
  {#each table.columns.slice(0, drawnRowCount) as column, columnPosition (column.id)}
    <ColumnRow
      {table}
      {column}
      {columnPosition}
      {dialectName}
      isForeignKey={foreignKeyColumnIds.has(column.id)}
      suggestedLink={suggestedLinks.get(column.id)}
      isDragged={columnDrag.rowId === column.id}
      isDragging={columnDrag.rowId !== null}
      shiftY={columnDrag.shiftOf(columnPosition, column.id)}
      onGripPointerDown={(event) => {
        if (columnList && actions.isEditable) {
          columnDrag.start(event, columnList, column.id, columnPosition);
        }
      }}
    />
  {/each}
  <!-- The place of the rows still to be drawn, so what is below them does not move. -->
  {#each table.columns.slice(drawnRowCount) as column (column.id)}
    <li role="presentation" aria-hidden="true" class="h-8"></li>
  {/each}
  {#if columnDrag.rowId}
    <!-- The open slot where the column will land. -->
    <li
      role="presentation"
      aria-hidden="true"
      data-column-drop-indicator
      class="pointer-events-none absolute right-2 left-0.5 rounded-md border border-dashed border-blueprint/60 bg-blueprint-soft/40"
      style="top: {columnDrag.slot.top}px; height: {columnDrag.slot.height}px;"
    ></li>
  {/if}
</ul>

<IndexList {table} />

<!-- The table's checks (CO-20.2), hidden while there are none. -->
{#if table.checks.length > 0 || isCheckDraftOpen}
  {#await loadCheckEditor() then { default: CheckEditor }}
    <CheckEditor {table} bind:isDraftOpen={isCheckDraftOpen} />
  {/await}
{/if}

<div class="mt-3 flex flex-wrap items-center justify-end gap-2 pr-2 pl-4">
  <ColumnTemplatesMenu
    tableName={table.name}
    isDisabled={!actions.isEditable}
    onAddTemplate={(template) => actions.addTemplateColumns(table.id, template)}
  />
  <button
    type="button"
    class="inline-flex h-8 items-center gap-1.5 rounded-md border bg-background px-3 text-sm hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
    title="{messages.indexEditing.addIndexTo(table.name)} ({formatShortcut("Mod+'")})"
    disabled={!indexActions.isEditable || table.columns.length < 2}
    onclick={() => indexActions.openDraft(table.id)}
  >
    <ListTreeIcon aria-hidden="true" class="size-3.5" />{messages.addIndex}
  </button>
  <button
    type="button"
    class="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
    title="{messages.columnEditing.addColumnTo(table.name)} ({formatShortcut('Mod+Enter')})"
    disabled={!actions.isEditable}
    onclick={() => void actions.addColumn(table.id)}
  >
    <PlusIcon aria-hidden="true" class="size-3.5" />{messages.addColumn}
  </button>
</div>
