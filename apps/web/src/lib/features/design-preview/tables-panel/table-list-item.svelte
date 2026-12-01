<script lang="ts">
  // A table in the Tables list. Closed, it shows the color, name and column count; clicking it
  // selects and locates the table (NV-02). The selected table opens in place with its columns
  // (CO-02), its composite indexes (IX-03) and the Add index (IX-02) and Add column (CO-01)
  // buttons; the pencil renames it (TB-03) and the `...` menu has the table actions.
  import ChevronDownIcon from "@lucide/svelte/icons/chevron-down";
  import CrosshairIcon from "@lucide/svelte/icons/crosshair";
  import EllipsisVerticalIcon from "@lucide/svelte/icons/ellipsis-vertical";
  import CopyIcon from "@lucide/svelte/icons/copy";
  import FolderInputIcon from "@lucide/svelte/icons/folder-input";
  import LayoutTemplateIcon from "@lucide/svelte/icons/layout-template";
  import KeyRoundIcon from "@lucide/svelte/icons/key-round";
  import LinkIcon from "@lucide/svelte/icons/link";
  import MessageSquareTextIcon from "@lucide/svelte/icons/message-square-text";
  import ListTreeIcon from "@lucide/svelte/icons/list-tree";
  import PencilIcon from "@lucide/svelte/icons/pencil";
  import PlusIcon from "@lucide/svelte/icons/plus";
  import SlidersHorizontalIcon from "@lucide/svelte/icons/sliders-horizontal";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import XIcon from "@lucide/svelte/icons/x";
  import { tick } from "svelte";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import type { SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { duplicateSelection } from "../editor-actions.ts";
  import { RowReorderDrag } from "./row-reorder-drag.svelte.ts";
  import ColumnRowEditor from "./column-row-editor.svelte";

  let {
    table,
    showsColumns = false,
  }: {
    table: SampleTable;
    /** Expand all tables (feature 11): a closed table lists its columns, read-only. */
    showsColumns?: boolean;
  } = $props();

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();

  const isOpen = $derived(editor.openTableId === table.id);
  /** Relationships that touch this table, for the link details toggle. */
  const linkCount = $derived(
    diagram.relationships.filter(
      (relationship) =>
        relationship.fromTableId === table.id || relationship.toTableId === table.id,
    ).length,
  );
  let itemElement = $state<HTMLLIElement | null>(null);
  let nameField = $state<HTMLInputElement | null>(null);
  let isRenaming = $state(false);
  /** The column last focused, where Add index starts. */
  let activeColumnId = $state<string | null>(null);
  let columnList = $state<HTMLUListElement | null>(null);
  /** Dragging a column's grip reorders the columns (CO-13.1); the drop is one undo step. */
  const columnDrag = new RowReorderDrag(
    (columnId, toIndex) => diagram.placeColumn(table.id, columnId, toIndex),
    ":scope > [data-column-editor]",
  );

  // The table opened from the canvas scrolls into view in the list.
  $effect(() => {
    if (isOpen && itemElement) {
      itemElement.scrollIntoView({ block: "nearest" });
    }
  });

  $effect(() => {
    if (editor.tableToRename === table.id) {
      editor.tableToRename = null;
      void startRenaming();
    }
  });

  async function startRenaming() {
    isRenaming = true;
    await tick();
    nameField?.focus();
    nameField?.select();
  }

  async function addColumn() {
    const columnId = diagram.addColumn(table.id);
    await tick();
    if (columnId) {
      editor.columnToFocus = columnId;
    }
  }

  function addIndex() {
    const startColumn =
      table.columns.find((column) => column.id === activeColumnId) ??
      table.columns.find((column) => column.keyType !== "primary") ??
      table.columns[0];
    diagram.addIndex(table.id, startColumn ? [startColumn.id] : []);
  }

  const iconButton =
    "inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
</script>

<li bind:this={itemElement} class="relative" data-table-item={table.id}>
  <span
    aria-hidden="true"
    class="absolute inset-y-0 left-0 w-[3px] rounded-r"
    style="background: var(--table-{table.color});"
  ></span>

  {#if !isOpen}
    <button
      type="button"
      onclick={() => editor.locateTable(table.id)}
      class="group flex w-full items-center gap-2.5 py-2 pr-3 pl-4 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
    >
      <span class="min-w-0 flex-1 truncate font-mono text-[13px] text-foreground">{table.name}</span
      >
      <span class="font-mono text-xs text-muted-foreground">
        {messages.columnCount(table.columns.length)}
      </span>
      <CrosshairIcon
        aria-hidden="true"
        class="size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
      />
      <span class="sr-only">, {messages.openTableHint}</span>
    </button>
    {#if showsColumns && table.columns.length > 0}
      <ul
        class="pr-3 pb-2 pl-4 font-mono text-[11.5px]"
        aria-label={messages.columnsOfTable(table.name)}
        data-read-only-columns={table.id}
      >
        {#each table.columns as column (column.id)}
          <li class="flex items-center gap-1.5 py-0.5">
            <span class="flex w-3 shrink-0 justify-center text-muted-foreground">
              {#if column.keyType === "primary"}
                <KeyRoundIcon aria-label={messages.primaryKeyColumn} class="size-3 text-key" />
              {:else if diagram.relationships.some((relationship) => relationship.fromColumnId === column.id)}
                <LinkIcon aria-label={messages.foreignKeyColumn} class="size-3 text-blueprint" />
              {/if}
            </span>
            <span class="min-w-0 flex-1 truncate text-foreground">{column.name}</span>
            <span class="max-w-1/2 truncate text-muted-foreground">
              {column.type}{column.isNullable ? "?" : ""}
            </span>
          </li>
        {/each}
      </ul>
    {/if}
  {:else}
    <section class="bg-blueprint-soft/40 pb-3" aria-label={messages.editTable(table.name)}>
      <div class="flex items-center gap-1 py-1.5 pr-2 pl-4">
        {#if isRenaming}
          <input
            bind:this={nameField}
            aria-label={messages.tableName}
            value={table.name}
            spellcheck="false"
            class="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 font-mono text-sm font-semibold focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none"
            onkeydown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              } else if (event.key === "Escape") {
                isRenaming = false;
              }
            }}
            onblur={(event) => {
              if (isRenaming) {
                diagram.renameTable(table.id, event.currentTarget.value);
              }
              isRenaming = false;
            }}
          />
        {:else}
          <button
            type="button"
            class="flex min-w-0 flex-1 items-center gap-1.5 rounded-md py-1 text-left focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
            aria-expanded="true"
            onclick={() => editor.selectTable(null)}
          >
            <ChevronDownIcon aria-hidden="true" class="size-3.5 shrink-0 text-muted-foreground" />
            <span class="truncate font-mono text-sm font-semibold text-foreground"
              >{table.name}</span
            >
          </button>
          <button
            type="button"
            class={iconButton}
            aria-label={messages.renameTable(table.name)}
            title="{messages.renameTable(table.name)} (F2)"
            onclick={startRenaming}
          >
            <PencilIcon aria-hidden="true" class="size-3.5" />
          </button>
        {/if}
        <button
          type="button"
          class="{iconButton} aria-pressed:bg-blueprint-soft aria-pressed:text-blueprint"
          aria-pressed={editor.areCommentFieldsShown}
          aria-label={messages.showCommentFields}
          title={messages.showCommentFields}
          onclick={() => editor.toggleCommentFields()}
        >
          <MessageSquareTextIcon aria-hidden="true" class="size-3.5" />
        </button>
        {#if linkCount > 0}
          <button
            type="button"
            class="{iconButton} w-auto gap-0.5 px-1 aria-pressed:bg-blueprint-soft aria-pressed:text-blueprint"
            aria-pressed={editor.isLinkDetailsShown}
            aria-label={messages.showLinkDetails(linkCount)}
            title={messages.showLinkDetails(linkCount)}
            onclick={() => editor.toggleLinkDetails()}
          >
            <LinkIcon aria-hidden="true" class="size-3.5" />
            <span class="font-mono text-[11px]">{linkCount}</span>
          </button>
        {/if}
        <button
          type="button"
          class={iconButton}
          aria-label={messages.locateTable(table.name)}
          onclick={() => editor.locateTable(table.id)}
        >
          <CrosshairIcon aria-hidden="true" class="size-3.5" />
        </button>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger class={iconButton} aria-label={messages.tableMoreOf(table.name)}>
            <EllipsisVerticalIcon aria-hidden="true" class="size-4" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Content class="w-56" align="end">
            <DropdownMenu.Item onSelect={() => editor.showLeftPanelTab("inspector")}>
              <SlidersHorizontalIcon aria-hidden="true" />{messages.tableSettings}
            </DropdownMenu.Item>
            <DropdownMenu.Sub>
              <DropdownMenu.SubTrigger>
                <FolderInputIcon aria-hidden="true" />{messages.moveToGroup}
              </DropdownMenu.SubTrigger>
              <DropdownMenu.SubContent class="w-44">
                <DropdownMenu.RadioGroup
                  value={table.groupId ?? ""}
                  onValueChange={(groupId) => diagram.setTableGroup(table.id, groupId || undefined)}
                >
                  <!-- No group first, then the groups (owner, 2026-12-02). -->
                  <DropdownMenu.RadioItem value="">{messages.noGroup}</DropdownMenu.RadioItem>
                  {#if diagram.groups.length > 0}
                    <DropdownMenu.Separator />
                  {/if}
                  {#each diagram.groups as group (group.id)}
                    <DropdownMenu.RadioItem value={group.id}>{group.name}</DropdownMenu.RadioItem>
                  {/each}
                </DropdownMenu.RadioGroup>
              </DropdownMenu.SubContent>
            </DropdownMenu.Sub>
            <DropdownMenu.Item
              onSelect={() => {
                editor.selectTable(table.id);
                duplicateSelection(editor, diagram);
              }}
            >
              <CopyIcon aria-hidden="true" />{messages.duplicateTable}
              <DropdownMenu.Shortcut class="font-mono tracking-normal">
                {formatShortcut("Mod+D")}
              </DropdownMenu.Shortcut>
            </DropdownMenu.Item>
            <DropdownMenu.Separator />
            <DropdownMenu.Item variant="destructive" onSelect={() => diagram.deleteTable(table.id)}>
              <Trash2Icon aria-hidden="true" />{messages.deleteTable}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      </div>

      <ul
        bind:this={columnList}
        class="relative space-y-1 pr-2 pl-0.5"
        aria-label={messages.columnsOf(table.name)}
      >
        {#each table.columns as column, columnIndex (column.id)}
          <ColumnRowEditor
            {table}
            {column}
            {columnIndex}
            onFocusColumn={(columnId) => (activeColumnId = columnId)}
            isDragged={columnDrag.rowId === column.id}
            dragOffsetY={columnDrag.offsetY}
            onGripPointerDown={(event) => {
              if (columnList) {
                columnDrag.start(event, columnList, column.id, columnIndex);
              }
            }}
          />
        {/each}
        {#if columnDrag.rowId}
          <li
            role="presentation"
            aria-hidden="true"
            data-column-drop-indicator
            class="pointer-events-none absolute right-2 left-0.5 z-20 h-0.5 -translate-y-1/2 rounded-full bg-blueprint"
            style="top: {columnDrag.indicatorTop}px;"
          ></li>
        {/if}
      </ul>

      {#if table.indexes.length > 0}
        <div class="mt-3 pr-2 pl-4">
          <p
            id="indexes-of-{table.id}"
            class="mb-1.5 font-mono text-[11px] tracking-wide text-muted-foreground uppercase"
          >
            {messages.indexes}
          </p>
          <ul class="space-y-1" aria-labelledby="indexes-of-{table.id}">
            {#each table.indexes as tableIndex (tableIndex.id)}
              {@const indexColumnNames = tableIndex.columnIds
                .map((columnId) => diagram.column(table.id, columnId)?.name)
                .filter(Boolean)
                .join(", ")}
              <li class="flex items-center gap-1.5 rounded-md border bg-card py-1 pr-1 pl-2">
                <ListTreeIcon aria-hidden="true" class="size-3.5 shrink-0 text-blueprint" />
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger
                    class="flex min-w-0 flex-1 items-center gap-1 rounded px-1 py-0.5 text-left font-mono text-[12px] hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
                    aria-label={messages.indexColumnsButton(
                      indexColumnNames || messages.noIndexColumns,
                    )}
                  >
                    <span
                      class="min-w-0 flex-1 truncate {indexColumnNames
                        ? ''
                        : 'text-muted-foreground'}"
                    >
                      {messages.indexColumns(indexColumnNames || messages.noIndexColumns)}
                    </span>
                    <ChevronDownIcon
                      aria-hidden="true"
                      class="size-3.5 shrink-0 text-muted-foreground"
                    />
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Content class="max-h-72 w-56" align="start">
                    <DropdownMenu.Label class="text-xs text-muted-foreground">
                      {messages.indexColumnsPicker}
                    </DropdownMenu.Label>
                    {#each table.columns as column (column.id)}
                      {@const position = tableIndex.columnIds.indexOf(column.id)}
                      <DropdownMenu.CheckboxItem
                        checked={position !== -1}
                        onCheckedChange={() =>
                          diagram.toggleIndexColumn(table.id, tableIndex.id, column.id)}
                        class="font-mono text-[12.5px]"
                      >
                        <span aria-hidden="true" class="w-4 text-center text-[11px] text-blueprint">
                          {position === -1 ? "" : position + 1}
                        </span>
                        {column.name}
                      </DropdownMenu.CheckboxItem>
                    {/each}
                  </DropdownMenu.Content>
                </DropdownMenu.Root>
                <button
                  type="button"
                  class="shrink-0 rounded border px-1.5 font-mono text-[10.5px] uppercase aria-pressed:border-blueprint/50 aria-pressed:bg-blueprint-soft aria-pressed:text-blueprint"
                  aria-pressed={tableIndex.isUnique}
                  onclick={() =>
                    diagram.setIndexUnique(table.id, tableIndex.id, !tableIndex.isUnique)}
                >
                  {messages.unique}
                </button>
                <button
                  type="button"
                  class="{iconButton} size-6"
                  aria-label={messages.deleteIndex}
                  onclick={() => diagram.deleteIndex(table.id, tableIndex.id)}
                >
                  <XIcon aria-hidden="true" class="size-3.5" />
                </button>
              </li>
            {/each}
          </ul>
        </div>
      {/if}

      <div class="mt-3 flex flex-wrap items-center justify-end gap-2 pr-2 pl-4">
        <!-- Column templates (feature 30): common sets in this dialect's types. -->
        <DropdownMenu.Root>
          <DropdownMenu.Trigger
            class="inline-flex h-8 items-center gap-1.5 rounded-md border bg-background px-3 text-sm hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
            aria-label={messages.columnTemplates.menuOf(table.name)}
          >
            <LayoutTemplateIcon aria-hidden="true" class="size-3.5" />{messages.columnTemplates
              .title}
          </DropdownMenu.Trigger>
          <DropdownMenu.Content class="w-64" align="end">
            {#each ["id", "timestamps", "softDelete"] as const as template (template)}
              <DropdownMenu.Item
                onSelect={() => {
                  if (diagram.addColumnsFromTemplate(table.id, template) === 0) {
                    toast(messages.columnTemplates.alreadyThere);
                  }
                }}
              >
                <span class="flex flex-col">
                  <span>{messages.columnTemplates.names[template]}</span>
                  <span class="font-mono text-[11px] text-muted-foreground">
                    {messages.columnTemplates.details[template]}
                  </span>
                </span>
              </DropdownMenu.Item>
            {/each}
          </DropdownMenu.Content>
        </DropdownMenu.Root>
        <button
          type="button"
          class="inline-flex h-8 items-center gap-1.5 rounded-md border bg-background px-3 text-sm hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
          title="{messages.addIndex} ({formatShortcut("Mod+'")})"
          onclick={addIndex}
        >
          <ListTreeIcon aria-hidden="true" class="size-3.5" />{messages.addIndex}
        </button>
        <button
          type="button"
          class="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/85 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          title="{messages.addColumn} ({formatShortcut('Mod+Enter')})"
          onclick={addColumn}
        >
          <PlusIcon aria-hidden="true" class="size-3.5" />{messages.addColumn}
        </button>
      </div>
    </section>
  {/if}
</li>
