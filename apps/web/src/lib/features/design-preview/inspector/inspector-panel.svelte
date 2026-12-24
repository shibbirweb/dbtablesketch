<script lang="ts">
  // The Inspector tab of the left panel (11-ui-architecture.md, Editor layout): the selected
  // table's settings: name (TB-03), color (TB-04), group and comment (TB-05). Columns and
  // indexes are edited in place in the Tables list. Each field is saved when it is left. A
  // selected group shows its settings instead: name, color (GR-05.2), its tables and Delete;
  // several selected tables (SE-01) show their list, a Group field that moves them all and
  // Delete.
  import ListIcon from "@lucide/svelte/icons/list";
  import MousePointerClickIcon from "@lucide/svelte/icons/mouse-pointer-click";

  import SchemaPrefixedName from "#lib/features/canvas-ui/schema-prefixed-name.svelte";
  import SeveralTablesInspector from "#lib/features/canvas-ui/several-tables-inspector.svelte";
  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import { groupColorChoices } from "#lib/features/canvas-ui/group-colors.ts";
  import GroupSettings from "#lib/features/canvas-ui/group-settings.svelte";
  import {
    tableColorNames,
    type GroupColorName,
  } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { alignSelection, distributeSelection } from "../editor-actions.ts";
  import PreviewSchemaField from "./preview-schema-field.svelte";

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();
  const selectedTable = $derived(
    editor.selectedTableId ? diagram.table(editor.selectedTableId) : undefined,
  );
  const selectedGroup = $derived(
    editor.selection?.kind === "group"
      ? diagram.groups.find((group) => group.id === editor.selection?.id)
      : undefined,
  );
  const multipleTables = $derived(
    editor.hasMultipleTablesSelected
      ? diagram.tables.filter((table) => editor.isTableSelected(table.id))
      : [],
  );
  /** The group all selected tables share: an id, "none", or "" when they are in several. */
  const multipleTablesGroup = $derived.by(() => {
    const groupIds = new Set(multipleTables.map((table) => table.groupId ?? "none"));
    const [onlyGroupId] = groupIds;
    return groupIds.size === 1 && onlyGroupId ? onlyGroupId : "";
  });
  const selectedGroupTables = $derived(
    selectedGroup ? diagram.tables.filter((table) => table.groupId === selectedGroup.id) : [],
  );

  const fieldClass =
    "h-8 w-full rounded-md border bg-background px-2 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
</script>

{#if selectedTable}
  {@const table = selectedTable}
  <div class="flex h-full min-h-0 flex-col overflow-y-auto">
    <section class="space-y-4 p-3" aria-label={messages.tableSettings}>
      <div class="flex items-center gap-2">
        <span
          aria-hidden="true"
          class="size-3 shrink-0 rounded-[3px]"
          style="background: var(--table-{table.color});"
        ></span>
        <h2 class="flex min-w-0 flex-1 font-mono text-sm font-semibold">
          <SchemaPrefixedName name={table.name} schemaName={diagram.schemaNameOf(table)} />
        </h2>
      </div>

      {#key table.id}
        <label class="block space-y-1">
          <span class="text-xs font-medium text-muted-foreground">{messages.tableName}</span>
          <input
            class="{fieldClass} font-mono"
            value={table.name}
            spellcheck="false"
            disabled={!diagram.isSchemaEditable}
            onchange={(event) => diagram.renameTable(table.id, event.currentTarget.value)}
          />
        </label>

        <fieldset class="space-y-1" disabled={!diagram.isSchemaEditable}>
          <legend class="text-xs font-medium text-muted-foreground">{messages.tableColor}</legend>
          <div class="flex flex-wrap gap-1.5 pt-1">
            {#each tableColorNames as colorName (colorName)}
              <label
                class="relative flex size-7 cursor-pointer items-center justify-center rounded-md border has-checked:border-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
              >
                <input
                  type="radio"
                  name="table-color"
                  value={colorName}
                  checked={table.color === colorName}
                  class="sr-only"
                  onchange={() => diagram.setTableColor(table.id, colorName)}
                />
                <span class="sr-only">{messages.tableColors[colorName]}</span>
                <span
                  aria-hidden="true"
                  class="size-4 rounded-[3px]"
                  style="background: var(--table-{colorName});"
                ></span>
              </label>
            {/each}
          </div>
        </fieldset>

        <label class="block space-y-1">
          <span class="text-xs font-medium text-muted-foreground">{messages.tableGroup}</span>
          <select
            class={fieldClass}
            value={table.groupId ?? ""}
            disabled={!diagram.isSchemaEditable}
            onchange={(event) =>
              diagram.setTableGroup(table.id, event.currentTarget.value || undefined)}
          >
            {#each diagram.groups as group (group.id)}
              <option value={group.id}>{group.name}</option>
            {/each}
            <option value="">{messages.noGroup}</option>
          </select>
        </label>

        <PreviewSchemaField tables={[table]} />

        <label class="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            class="size-3.5 accent-(--blueprint)"
            checked={Boolean(table.isCollapsed)}
            onchange={(event) =>
              diagram.setTablesCollapsed([table.id], event.currentTarget.checked)}
          />
          {messages.collapsedOnCanvas}
        </label>

        <label class="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            class="size-3.5 accent-(--blueprint)"
            checked={Boolean(table.isLocked)}
            onchange={(event) => diagram.setTablesLocked([table.id], event.currentTarget.checked)}
          />
          {messages.lockedInPlace}
        </label>

        <label class="block space-y-1">
          <span class="text-xs font-medium text-muted-foreground">{messages.tableComment}</span>
          <textarea
            class="{fieldClass} h-auto min-h-16 py-1.5"
            rows="3"
            value={table.comment ?? ""}
            disabled={!diagram.isSchemaEditable}
            onchange={(event) => diagram.setTableComment(table.id, event.currentTarget.value)}
          ></textarea>
        </label>
      {/key}

      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-blueprint hover:bg-blueprint-soft"
        onclick={() => editor.showLeftPanelTab("tables")}
      >
        <ListIcon aria-hidden="true" class="size-3.5" />{messages.editColumnsInList}
      </button>
    </section>
  </div>
{:else if multipleTables.length > 1}
  <SeveralTablesInspector
    isEditable={diagram.isSchemaEditable}
    canArrange
    tables={multipleTables.map((table) => ({
      id: table.id,
      name: table.name,
      schemaName: diagram.schemaNameOf(table),
      color: `var(--table-${table.color})`,
    }))}
    groupField={{
      groups: diagram.groups,
      value: multipleTablesGroup,
      onChange: (groupId) =>
        diagram.setTablesGroup(
          multipleTables.map((table) => table.id),
          groupId,
        ),
    }}
    onAlign={(alignment) => alignSelection(editor, diagram, alignment)}
    onDistribute={(axis) => distributeSelection(editor, diagram, axis)}
    onLocate={(tableId) => editor.locateTable(tableId)}
    onDelete={() => {
      diagram.deleteTables(multipleTables.map((table) => table.id));
      editor.select(null);
    }}
  >
    {#snippet schemaField()}<PreviewSchemaField tables={multipleTables} />{/snippet}
  </SeveralTablesInspector>
{:else if selectedGroup}
  {@const group = selectedGroup}
  <GroupSettings
    isEditable={diagram.isSchemaEditable}
    id={group.id}
    name={group.name}
    color="var(--table-{group.color})"
    colorName={group.color}
    colors={groupColorChoices}
    tables={selectedGroupTables.map((table) => ({
      id: table.id,
      name: table.name,
      schemaName: diagram.schemaNameOf(table),
      color: `var(--table-${table.color})`,
    }))}
    onRename={(name) => diagram.renameGroup(group.id, name)}
    onColorChange={(colorName) => diagram.setGroupColor(group.id, colorName as GroupColorName)}
    onLocate={(tableId) => editor.locateTable(tableId)}
    onDelete={() => {
      diagram.deleteGroup(group.id);
      editor.select(null);
    }}
  />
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
