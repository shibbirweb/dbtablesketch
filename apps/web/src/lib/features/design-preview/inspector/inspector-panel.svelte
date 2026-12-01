<script lang="ts">
  // The Inspector tab of the left panel (11-ui-architecture.md, Editor layout): the selected
  // table's settings: name (TB-03), color (TB-04), group and comment (TB-05). Columns and
  // indexes are edited in place in the Tables list. Each field is saved when it is left. A
  // selected group shows its settings instead: name, color (GR-05.2), its tables and Delete;
  // several selected tables (SE-01) show their list, a Group field that moves them all and
  // Delete.
  import ListIcon from "@lucide/svelte/icons/list";
  import MousePointerClickIcon from "@lucide/svelte/icons/mouse-pointer-click";
  import AlignCenterHorizontalIcon from "@lucide/svelte/icons/align-center-horizontal";
  import AlignCenterVerticalIcon from "@lucide/svelte/icons/align-center-vertical";
  import AlignEndHorizontalIcon from "@lucide/svelte/icons/align-end-horizontal";
  import AlignEndVerticalIcon from "@lucide/svelte/icons/align-end-vertical";
  import AlignHorizontalDistributeCenterIcon from "@lucide/svelte/icons/align-horizontal-distribute-center";
  import AlignStartHorizontalIcon from "@lucide/svelte/icons/align-start-horizontal";
  import AlignStartVerticalIcon from "@lucide/svelte/icons/align-start-vertical";
  import AlignVerticalDistributeCenterIcon from "@lucide/svelte/icons/align-vertical-distribute-center";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";

  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
  import { groupColorNames, tableColorNames } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  import type { Alignment, DistributeAxis } from "../arrange-tables.ts";
  import { alignSelection, distributeSelection } from "../editor-actions.ts";

  const alignButtons: { alignment: Alignment; icon: typeof Trash2Icon }[] = [
    { alignment: "left", icon: AlignStartVerticalIcon },
    { alignment: "center", icon: AlignCenterVerticalIcon },
    { alignment: "right", icon: AlignEndVerticalIcon },
    { alignment: "top", icon: AlignStartHorizontalIcon },
    { alignment: "middle", icon: AlignCenterHorizontalIcon },
    { alignment: "bottom", icon: AlignEndHorizontalIcon },
  ];
  const distributeButtons: { axis: DistributeAxis; icon: typeof Trash2Icon }[] = [
    { axis: "horizontal", icon: AlignHorizontalDistributeCenterIcon },
    { axis: "vertical", icon: AlignVerticalDistributeCenterIcon },
  ];
  const arrangeButton =
    "flex size-8 items-center justify-center rounded-md border text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40";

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
        <h2 class="min-w-0 flex-1 truncate font-mono text-sm font-semibold">{table.name}</h2>
      </div>

      {#key table.id}
        <label class="block space-y-1">
          <span class="text-xs font-medium text-muted-foreground">{messages.tableName}</span>
          <input
            class="{fieldClass} font-mono"
            value={table.name}
            spellcheck="false"
            onchange={(event) => diagram.renameTable(table.id, event.currentTarget.value)}
          />
        </label>

        <fieldset class="space-y-1">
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
            onchange={(event) =>
              diagram.setTableGroup(table.id, event.currentTarget.value || undefined)}
          >
            {#each diagram.groups as group (group.id)}
              <option value={group.id}>{group.name}</option>
            {/each}
            <option value="">{messages.noGroup}</option>
          </select>
        </label>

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
  <div class="flex h-full min-h-0 flex-col overflow-y-auto">
    <section class="space-y-4 p-3" aria-label={messages.selectedTablesSettings}>
      <h2 class="text-sm font-semibold">{messages.tablesSelected(multipleTables.length)}</h2>

      <div class="space-y-1" role="group" aria-label={messages.arrange.title}>
        <span class="text-xs font-medium text-muted-foreground">{messages.arrange.title}</span>
        <div class="flex flex-wrap gap-1 pt-0.5">
          {#each alignButtons as { alignment, icon: AlignIcon } (alignment)}
            <button
              type="button"
              class={arrangeButton}
              aria-label={messages.arrange.align[alignment]}
              title={messages.arrange.align[alignment]}
              onclick={() => alignSelection(editor, diagram, alignment)}
            >
              <AlignIcon aria-hidden="true" class="size-4" />
            </button>
          {/each}
          <span aria-hidden="true" class="mx-0.5 w-px self-stretch bg-border"></span>
          {#each distributeButtons as { axis, icon: DistributeIcon } (axis)}
            <button
              type="button"
              class={arrangeButton}
              aria-label={messages.arrange.distribute[axis]}
              title={multipleTables.length < 3
                ? messages.arrange.distributeNeedsThree
                : messages.arrange.distribute[axis]}
              disabled={multipleTables.length < 3}
              onclick={() => distributeSelection(editor, diagram, axis)}
            >
              <DistributeIcon aria-hidden="true" class="size-4" />
            </button>
          {/each}
        </div>
      </div>

      <label class="block space-y-1">
        <span class="text-xs font-medium text-muted-foreground">{messages.tableGroup}</span>
        <select
          class={fieldClass}
          value={multipleTablesGroup}
          onchange={(event) => {
            const choice = event.currentTarget.value;
            diagram.setTablesGroup(
              multipleTables.map((table) => table.id),
              choice === "none" ? undefined : choice,
            );
          }}
        >
          {#if multipleTablesGroup === ""}
            <option value="" disabled>{messages.severalGroups}</option>
          {/if}
          {#each diagram.groups as group (group.id)}
            <option value={group.id}>{group.name}</option>
          {/each}
          <option value="none">{messages.noGroup}</option>
        </select>
      </label>

      <ul class="space-y-0.5">
        {#each multipleTables as table (table.id)}
          <li>
            <button
              type="button"
              class="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left font-mono text-sm hover:bg-accent"
              aria-label={messages.locateTable(table.name)}
              onclick={() => editor.locateTable(table.id)}
            >
              <span
                aria-hidden="true"
                class="size-2.5 shrink-0 rounded-[2px]"
                style="background: var(--table-{table.color});"
              ></span>
              <span class="truncate">{table.name}</span>
            </button>
          </li>
        {/each}
      </ul>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-destructive hover:bg-destructive/10"
        onclick={() => {
          diagram.deleteTables(multipleTables.map((table) => table.id));
          editor.select(null);
        }}
      >
        <Trash2Icon aria-hidden="true" class="size-3.5" />{messages.deleteTables(
          multipleTables.length,
        )}
      </button>
    </section>
  </div>
{:else if selectedGroup}
  {@const group = selectedGroup}
  <div class="flex h-full min-h-0 flex-col overflow-y-auto">
    <section class="space-y-4 p-3" aria-label={messages.groupSettings}>
      <div class="flex items-center gap-2">
        <span
          aria-hidden="true"
          class="size-3 shrink-0 rounded-[3px]"
          style="background: var(--table-{group.color});"
        ></span>
        <h2 class="min-w-0 flex-1 truncate font-mono text-sm font-semibold">{group.name}</h2>
      </div>

      {#key group.id}
        <label class="block space-y-1">
          <span class="text-xs font-medium text-muted-foreground">{messages.groupName}</span>
          <input
            class="{fieldClass} font-mono"
            value={group.name}
            spellcheck="false"
            onchange={(event) => {
              diagram.renameGroup(group.id, event.currentTarget.value);
              event.currentTarget.value = group.name;
            }}
          />
        </label>

        <fieldset class="space-y-1">
          <legend class="text-xs font-medium text-muted-foreground">{messages.groupColor}</legend>
          <div class="flex flex-wrap gap-1.5 pt-1">
            {#each groupColorNames as colorName (colorName)}
              <label
                class="relative flex size-7 cursor-pointer items-center justify-center rounded-md border has-checked:border-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
              >
                <input
                  type="radio"
                  name="group-color"
                  value={colorName}
                  checked={group.color === colorName}
                  class="sr-only"
                  onchange={() => diagram.setGroupColor(group.id, colorName)}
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
      {/key}

      <section class="space-y-1" aria-label={messages.groupTables(selectedGroupTables.length)}>
        <h3 class="text-xs font-medium text-muted-foreground">
          {messages.groupTables(selectedGroupTables.length)}
        </h3>
        {#if selectedGroupTables.length === 0}
          <p class="text-sm text-muted-foreground">{messages.noGroupTables}</p>
        {:else}
          <ul class="space-y-0.5">
            {#each selectedGroupTables as table (table.id)}
              <li>
                <button
                  type="button"
                  class="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left font-mono text-sm hover:bg-accent"
                  aria-label={messages.locateTable(table.name)}
                  onclick={() => editor.locateTable(table.id)}
                >
                  <span
                    aria-hidden="true"
                    class="size-2.5 shrink-0 rounded-[2px]"
                    style="background: var(--table-{table.color});"
                  ></span>
                  <span class="truncate">{table.name}</span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </section>

      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-destructive hover:bg-destructive/10"
        onclick={() => {
          diagram.deleteGroup(group.id);
          editor.select(null);
        }}
      >
        <Trash2Icon aria-hidden="true" class="size-3.5" />{messages.deleteGroup}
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
