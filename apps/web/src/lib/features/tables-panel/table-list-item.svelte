<script lang="ts">
  // A table in the Tables list. Closed, it shows its color, name and column count as the design
  // preview does, with its columns read-only when every table's columns are shown (TB-10.2);
  // clicking it selects the table, opens it here and brings it into view (NV-02.1). Open, it
  // shows its columns (TB-10.1), a pencil to rename it (TB-03.1), Show comment fields (CO-12.4),
  // its link count with Show link details (RL-08.2), a crosshair that selects it and brings it
  // into view again (CV-08.1) and a menu with its settings, Duplicate (TB-06) and Delete (TB-07). A new table's name field takes focus with the name
  // selected (TB-02.2). The list measures the row (`measure`), since it draws only rows in view.
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import CopyIcon from "@lucide/svelte/icons/copy";
  import CrosshairIcon from "@lucide/svelte/icons/crosshair";
  import EllipsisVerticalIcon from "@lucide/svelte/icons/ellipsis-vertical";
  import KeyRoundIcon from "@lucide/svelte/icons/key-round";
  import LinkIcon from "@lucide/svelte/icons/link";
  import MessageSquareTextIcon from "@lucide/svelte/icons/message-square-text";
  import PencilIcon from "@lucide/svelte/icons/pencil";
  import ShieldCheckIcon from "@lucide/svelte/icons/shield-check";
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import type { Id, IndexEntry, RelationshipRender } from "@dbtablesketch/core-protocol";
  import type { Attachment } from "svelte/attachments";
  import { tick } from "svelte";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { useTableActions } from "#lib/commands/table-actions.svelte.ts";
  import { tableColorStyle } from "#lib/features/canvas/table-colors.ts";
  import { shownNameOf } from "#lib/features/canvas-ui/name-with-schema.ts";
  import SchemaPrefixedName from "#lib/features/canvas-ui/schema-prefixed-name.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { useCoreSession } from "#lib/state/core-session.svelte.ts";
  import { useDiagramEnums } from "#lib/state/diagram-enums.svelte.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { useTableDetails } from "#lib/state/table-details.svelte.ts";
  import { useViewportState } from "#lib/state/viewport-state.svelte.ts";

  import { useIndexActions } from "#lib/commands/index-actions.svelte.ts";

  import { foreignKeyColumnIdsOf, linkCountOfTable } from "./attached-links.ts";
  import ColumnList from "./column-list.svelte";
  import { typeText } from "./column-type-text.ts";
  import { useExpandedTables } from "./expanded-tables.svelte.ts";

  let {
    table: entry,
    showsColumns = false,
    measure,
  }: {
    table: IndexEntry;
    /** Every table's columns shown, read-only, while it is closed (TB-10.2). */
    showsColumns?: boolean;
    /** Measures the row for the list's virtual window. */
    measure?: Attachment<HTMLElement>;
  } = $props();

  const tableId = $derived(entry.id);
  const tableName = $derived(entry.name);
  /** With its schema when it shows one (DB-09.3), for the labels of a table's buttons. */
  const shownName = $derived(shownNameOf(entry));

  const actions = useTableActions();
  const indexActions = useIndexActions();
  const details = useTableDetails();
  const namedEnums = useDiagramEnums();
  const expandedTables = useExpandedTables();
  const index = useDiagramIndex();
  const layout = useLayoutState();
  const selection = useSelectionState();
  const session = useCoreSession();
  const viewport = useViewportState();

  const isExpanded = $derived(expandedTables.isExpanded(tableId));
  const isSelected = $derived(selection.isSelected(tableId));
  const table = $derived(isExpanded || showsColumns ? details.table(tableId) : undefined);
  let nameField = $state<HTMLInputElement | null>(null);
  let isRenaming = $state(false);
  let isRenameCancelled = false;
  /** Add check in the `...` menu opens a new check under the table's indexes (CO-20.2). */
  let isCheckDraftOpen = $state(false);
  /** Every relationship with the columns it joins, read while the table is open. */
  let relationships = $state.raw<readonly RelationshipRender[]>([]);
  /** Relationships that touch the open table, for its Show link details button (RL-08.2). */
  const linkCount = $derived(linkCountOfTable(tableId, relationships));
  /** The open table's foreign keys, marked with a link in their name fields as in the preview. */
  const foreignKeyColumnIds = $derived<ReadonlySet<Id>>(foreignKeyColumnIdsOf(relationships));

  // The open table reads the relationships again after every change to the diagram.
  $effect(() => {
    if (!isExpanded) {
      return;
    }
    void session.revision;
    let isCurrent = true;
    void session
      .joinedColumns()
      .catch(() => [])
      .then((joined) => {
        if (isCurrent) {
          relationships = joined;
        }
      });
    return () => {
      isCurrent = false;
    };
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

  /** Closes the table and clears the selection, as in the design preview (TB-10.1). */
  function closeTable() {
    expandedTables.collapse(tableId);
    selection.select(null);
  }

  const iconButton =
    "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40";
</script>

<li
  {@attach measure}
  data-row-key={tableId}
  data-row-shape={isExpanded || showsColumns ? undefined : "closed-table"}
  class="relative {isSelected ? 'bg-blueprint-soft/40' : ''}"
  data-table-item={tableId}
  aria-current={isSelected ? "true" : undefined}
>
  <span
    aria-hidden="true"
    class="absolute inset-y-0 left-0 w-[3px] rounded-r"
    style="background: {tableColorStyle(entry.color)};"
  ></span>

  {#if !isExpanded}
    <button
      type="button"
      onclick={openTable}
      aria-expanded="false"
      class="group flex w-full items-center gap-2.5 py-2 pr-3 pl-4 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
    >
      <SchemaPrefixedName
        name={tableName}
        schemaName={entry.schema_name}
        class="min-w-0 flex-1 font-mono text-[13px] text-foreground"
      />
      <span class="font-mono text-xs text-muted-foreground">
        {messages.columnCount(entry.column_count)}
      </span>
      <CrosshairIcon
        aria-hidden="true"
        class="size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
      />
      <span class="sr-only">, {messages.openTableHint}</span>
    </button>
    {#if showsColumns && table && table.columns.length > 0}
      <ul
        class="pr-3 pb-2 pl-4 font-mono text-[11.5px]"
        aria-label={messages.columnsOfTable(shownName)}
        data-read-only-columns={tableId}
      >
        {#each table.columns as column (column.id)}
          <li class="flex items-center gap-1.5 py-0.5">
            <span class="flex w-3 shrink-0 justify-center text-muted-foreground">
              {#if column.primary_key}
                <KeyRoundIcon aria-label={messages.primaryKeyColumn} class="size-3 text-key" />
              {/if}
            </span>
            <span class="min-w-0 flex-1 truncate text-foreground">{column.name}</span>
            <span class="max-w-1/2 truncate text-muted-foreground">
              {typeText(column.type, namedEnums.names)}{column.nullable ? "?" : ""}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
  {:else}
    <section class="pb-3" aria-label={messages.editTable(shownName)}>
      <div class="flex items-center gap-1 py-1.5 pr-2 pl-4">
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
            onclick={closeTable}
          >
            <ChevronDownIcon aria-hidden="true" class="size-3.5 shrink-0 text-muted-foreground" />
            <SchemaPrefixedName
              name={tableName}
              schemaName={entry.schema_name}
              class="font-mono text-sm font-semibold text-foreground"
            />
          </button>
          <button
            type="button"
            class={iconButton}
            aria-label={messages.renameTable(shownName)}
            title="{messages.renameTable(shownName)} (F2)"
            disabled={!actions.isEditable}
            onclick={startRenaming}
          >
            <PencilIcon aria-hidden="true" class="size-3.5" />
          </button>
        {/if}
        <button
          type="button"
          class="{iconButton} aria-pressed:bg-blueprint-soft aria-pressed:text-blueprint"
          aria-pressed={layout.areCommentFieldsShown}
          aria-label={messages.showCommentFields}
          title={messages.showCommentFields}
          onclick={() => layout.toggleCommentFields()}
        >
          <MessageSquareTextIcon aria-hidden="true" class="size-3.5" />
        </button>
        {#if linkCount > 0}
          <button
            type="button"
            class="{iconButton} w-auto gap-0.5 px-1 aria-pressed:bg-blueprint-soft aria-pressed:text-blueprint"
            aria-pressed={layout.isLinkDetailsShown}
            aria-label={messages.showLinkDetails(linkCount)}
            title={messages.showLinkDetails(linkCount)}
            onclick={() => layout.toggleLinkDetails()}
          >
            <LinkIcon aria-hidden="true" class="size-3.5" />
            <span class="font-mono text-[11px]">{linkCount}</span>
          </button>
        {/if}
        <button
          type="button"
          class={iconButton}
          aria-label={messages.locateTable(shownName)}
          onclick={openTable}
        >
          <CrosshairIcon aria-hidden="true" class="size-3.5" />
        </button>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger
            class={iconButton}
            aria-label={messages.tableMoreOf(shownName)}
            data-table-menu
          >
            <EllipsisVerticalIcon aria-hidden="true" class="size-4" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Content
            class="w-56"
            align="end"
            onCloseAutoFocus={(event) => {
              if (isCheckDraftOpen) {
                event.preventDefault();
              }
            }}
          >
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
            <DropdownMenu.Item
              disabled={!actions.isEditable}
              onSelect={() => (isCheckDraftOpen = true)}
            >
              <ShieldCheckIcon aria-hidden="true" />{messages.addCheck}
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
        <ColumnList {table} {foreignKeyColumnIds} bind:isCheckDraftOpen />
      {/if}
    </section>
  {/if}
</li>
