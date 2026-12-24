<script lang="ts">
  // The Inspector tab of the left panel (11-ui-architecture.md, Editor layout): the selected
  // table's name (TB-03), one of 12 colors (TB-04) and its comment (TB-05), with Duplicate (TB-06)
  // and Delete (TB-07). Each field is saved when it is left; columns are edited in the Tables
  // list. The table is read with `object.get`, so it may be off screen.
  import CopyIcon from "@lucide/svelte/icons/copy";
  import ListIcon from "@lucide/svelte/icons/list";
  import MousePointerClickIcon from "@lucide/svelte/icons/mouse-pointer-click";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import type { IndexEntry } from "@dbtablesketch/core-protocol";

  import { useNoteAndGroupActions } from "#lib/commands/note-and-group-actions.ts";
  import { useTableActions } from "#lib/commands/table-actions.svelte.ts";
  import { groupColorChoices } from "#lib/features/canvas-ui/group-colors.ts";
  import GroupSettings from "#lib/features/canvas-ui/group-settings.svelte";
  import SchemaPrefixedName from "#lib/features/canvas-ui/schema-prefixed-name.svelte";
  import SeveralTablesInspector from "#lib/features/canvas-ui/several-tables-inspector.svelte";
  import {
    tableColorName,
    tableColors,
    tableColorStyle,
  } from "#lib/features/canvas/table-colors.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { useTableDetails } from "#lib/state/table-details.svelte.ts";
  import { useViewportState } from "#lib/state/viewport-state.svelte.ts";

  import { loadSchemaFieldEditor } from "./load-schema-field.ts";

  const actions = useTableActions();
  const notesAndGroups = useNoteAndGroupActions();
  const details = useTableDetails();
  const index = useDiagramIndex();
  const layout = useLayoutState();
  const selection = useSelectionState();
  const viewport = useViewportState();

  /** Several selected tables show their own view (SE-06, the design preview's). */
  const selectedTables = $derived(
    selection.selectedIds.flatMap((id) => {
      const entry = index.get(id);
      return entry?.kind === "table" ? [entry] : [];
    }),
  );

  /** Selects one table of the list and brings it into view, as the design preview does. */
  function locateTable(tableId: string) {
    selection.select(tableId);
    const entry = index.get(tableId);
    if (entry) {
      viewport.centerOn(entry);
    }
  }

  /** The group all selected tables share: an id, "none", or "" when they are in several. */
  const selectedTablesGroup = $derived.by(() => {
    const groupIds = new Set(selectedTables.map((entry) => entry.group_id ?? "none"));
    const [onlyGroupId] = groupIds;
    return groupIds.size === 1 && onlyGroupId ? onlyGroupId : "";
  });

  /** A selected group shows its settings (GR-09.3, the design preview's). */
  const selectedGroup = $derived.by(() => {
    const [onlyId] = selection.selectedIds;
    const entry = onlyId && selection.selectedIds.length === 1 ? index.get(onlyId) : undefined;
    return entry?.kind === "group" ? entry : undefined;
  });

  const selectedTableId = $derived(
    selection.primaryId && index.get(selection.primaryId)?.kind === "table"
      ? selection.primaryId
      : null,
  );
  const table = $derived(selectedTableId ? details.table(selectedTableId) : undefined);
  const selectedColorName = $derived(table ? tableColorName(table.color) : undefined);
  /** Collapsed on the canvas (TB-13.1), from the light index: a collapsed table is its header. */
  const isCollapsed = $derived(
    selectedTableId !== null && index.get(selectedTableId)?.collapsed === true,
  );
  /** Locked in place (TB-14.1), from the light index. */
  const isLocked = $derived(
    selectedTableId !== null && index.get(selectedTableId)?.locked === true,
  );

  const fieldClass =
    "h-8 w-full rounded-md border bg-background px-2 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:opacity-60";
  const actionButton =
    "inline-flex h-8 items-center gap-1.5 rounded-md border bg-background px-3 text-sm hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40";
</script>

<!-- The schema of the tables (DB-09.1), where the dialect has schemas; as in the design preview. -->
{#snippet schemaFieldOf(tables: readonly IndexEntry[])}
  {#await loadSchemaFieldEditor() then { default: SchemaFieldEditor }}
    <SchemaFieldEditor {tables} />
  {/await}
{/snippet}

{#if selectedTables.length > 1}
  <!-- Its list is built when the tab is shown, not in the task that selected the tables
       (PF-01.5). -->
  {#if layout.leftPanelTab === "inspector"}
    <SeveralTablesInspector
      tables={selectedTables.map((entry) => ({
        id: entry.id,
        name: entry.name,
        schemaName: entry.schema_name,
        color: tableColorStyle(entry.color),
      }))}
      isEditable={actions.isEditable}
      canArrange={actions.canArrange}
      onAlign={(alignment) => void actions.alignTables(selection.selectedIds, alignment)}
      onDistribute={(axis) => void actions.distributeTables(selection.selectedIds, axis)}
      groupField={{
        groups: index.groups,
        value: selectedTablesGroup,
        onChange: (groupId) =>
          void notesAndGroups.setTablesGroup(
            selectedTables.map((entry) => entry.id),
            groupId ?? null,
          ),
      }}
      onLocate={locateTable}
      onDelete={() => void actions.deleteTables(selection.selectedIds)}
    >
      {#snippet schemaField()}{@render schemaFieldOf(selectedTables)}{/snippet}
    </SeveralTablesInspector>
  {/if}
{:else if selectedGroup}
  {@const group = selectedGroup}
  <GroupSettings
    id={group.id}
    name={group.name}
    color={tableColorStyle(group.color)}
    colorName={tableColorName(group.color)}
    colors={groupColorChoices}
    tables={index.tablesOf(group.id).map((entry) => ({
      id: entry.id,
      name: entry.name,
      schemaName: entry.schema_name,
      color: tableColorStyle(entry.color),
    }))}
    isEditable={notesAndGroups.isEditable}
    onRename={(name) => void notesAndGroups.renameGroup(group.id, name)}
    onColorChange={(colorName) => void notesAndGroups.setGroupColor(group.id, colorName)}
    onLocate={locateTable}
    onDelete={() => {
      void notesAndGroups.deleteGroup(group.id);
      selection.clear();
    }}
  />
{:else if table}
  <div class="flex h-full min-h-0 flex-col overflow-y-auto">
    <section class="space-y-4 p-3" aria-label={messages.tableSettings}>
      <div class="flex items-center gap-2">
        <span
          aria-hidden="true"
          class="size-3 shrink-0 rounded-[3px]"
          style="background: {tableColorStyle(table.color)};"
        ></span>
        <h2 class="flex min-w-0 flex-1 font-mono text-sm font-semibold">
          <SchemaPrefixedName name={table.name} schemaName={index.get(table.id)?.schema_name} />
        </h2>
      </div>

      {#key `${table.id}-${table.name}`}
        <label class="block space-y-1">
          <span class="text-xs font-medium text-muted-foreground">{messages.tableName}</span>
          <input
            class="{fieldClass} font-mono"
            value={table.name}
            spellcheck="false"
            disabled={!actions.isEditable}
            onkeydown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              }
            }}
            onchange={async (event) => {
              const input = event.currentTarget;
              const isRenamed = await actions.renameTable(table.id, input.value);
              if (!isRenamed) {
                input.value = table.name;
              }
            }}
          />
        </label>
      {/key}

      <fieldset class="space-y-1" disabled={!actions.isEditable}>
        <legend class="text-xs font-medium text-muted-foreground">{messages.tableColor}</legend>
        <div class="flex flex-wrap gap-1.5 pt-1">
          {#each tableColors as color (color.name)}
            <label
              class="relative flex size-7 cursor-pointer items-center justify-center rounded-md border has-checked:border-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
            >
              <input
                type="radio"
                name="table-color"
                value={color.name}
                checked={selectedColorName === color.name}
                class="sr-only"
                onchange={() => void actions.setTableColor(table.id, color.hex)}
              />
              <span class="sr-only">{messages.tableColors[color.name]}</span>
              <span
                aria-hidden="true"
                class="size-4 rounded-[3px]"
                style="background: var(--table-{color.name});"
              ></span>
            </label>
          {/each}
        </div>
      </fieldset>

      <!-- The table's group (GR-02.1), as in the design preview. -->
      <label class="block space-y-1">
        <span class="text-xs font-medium text-muted-foreground">{messages.tableGroup}</span>
        <select
          class={fieldClass}
          value={index.get(table.id)?.group_id ?? ""}
          disabled={!actions.isEditable}
          onchange={(event) =>
            void notesAndGroups.setTablesGroup([table.id], event.currentTarget.value || null)}
        >
          {#each index.groups as group (group.id)}
            <option value={group.id}>{group.name}</option>
          {/each}
          <option value="">{messages.noGroup}</option>
        </select>
      </label>

      {@render schemaFieldOf(selectedTables)}

      <label class="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          class="size-3.5 accent-(--blueprint)"
          checked={isCollapsed}
          disabled={!actions.canArrange}
          onchange={(event) =>
            void actions.setTablesCollapsed([table.id], event.currentTarget.checked)}
        />
        {messages.collapsedOnCanvas}
      </label>

      <label class="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          class="size-3.5 accent-(--blueprint)"
          checked={isLocked}
          disabled={!actions.canArrange}
          onchange={(event) =>
            void actions.setTablesLocked([table.id], event.currentTarget.checked)}
        />
        {messages.lockedInPlace}
      </label>

      {#key `${table.id}-${table.comment}`}
        <label class="block space-y-1">
          <span class="text-xs font-medium text-muted-foreground">{messages.tableComment}</span>
          <textarea
            class="{fieldClass} h-auto min-h-16 py-1.5"
            rows="3"
            value={table.comment}
            disabled={!actions.isEditable}
            onchange={(event) => void actions.setTableComment(table.id, event.currentTarget.value)}
          ></textarea>
        </label>
      {/key}

      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class={actionButton}
          disabled={!actions.isEditable}
          title="{messages.tableEditing.duplicate} (Ctrl/Cmd+D)"
          onclick={() => void actions.duplicateTable(table.id)}
        >
          <CopyIcon aria-hidden="true" class="size-3.5" />{messages.tableEditing.duplicate}
        </button>
        <button
          type="button"
          class="{actionButton} text-destructive"
          disabled={!actions.isEditable}
          onclick={() => void actions.deleteTables([table.id])}
        >
          <Trash2Icon aria-hidden="true" class="size-3.5" />{messages.tableEditing.delete}
        </button>
      </div>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-blueprint hover:bg-blueprint-soft"
        onclick={() => layout.showLeftPanelTab("tables")}
      >
        <ListIcon aria-hidden="true" class="size-3.5" />{messages.editColumnsInList}
      </button>
    </section>
  </div>
{:else}
  <div class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
    <span
      class="flex size-10 items-center justify-center rounded-lg border border-dashed border-blueprint/50 text-blueprint"
    >
      <MousePointerClickIcon aria-hidden="true" class="size-5" />
    </span>
    <p class="max-w-56 text-sm text-muted-foreground">{messages.noTableSelected}</p>
  </div>
{/if}
