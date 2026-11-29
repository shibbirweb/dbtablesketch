<script lang="ts">
  // The Inspector tab of the left panel (11-ui-architecture.md, Editor layout): the selected
  // table's name, color and comment, its columns as a grid with inline controls (CO-02) and its
  // indexes (IX-03). In the design preview the fields show the sample data; edits go through the
  // core in Phase 1.
  import CrosshairIcon from "@lucide/svelte/icons/crosshair";
  import KeyRoundIcon from "@lucide/svelte/icons/key-round";
  import LinkIcon from "@lucide/svelte/icons/link";
  import ListTreeIcon from "@lucide/svelte/icons/list-tree";
  import MousePointerClickIcon from "@lucide/svelte/icons/mouse-pointer-click";
  import PlusIcon from "@lucide/svelte/icons/plus";

  import { useEditorPreviewState } from "#lib/features/design-preview/editor-preview-state.svelte.ts";
  import { tableColorNames } from "#lib/features/design-preview/sample-schema.ts";
  import type { SampleTable } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  let { tables }: { tables: SampleTable[] } = $props();

  const editor = useEditorPreviewState();
  const selectedTable = $derived(tables.find((table) => table.id === editor.selectedTableId));

  const fieldClass =
    "h-8 w-full rounded-md border bg-background px-2 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
  const cellInputClass =
    "h-7 w-full min-w-0 rounded border border-transparent bg-transparent px-1.5 font-mono text-[12px] hover:border-border focus-visible:border-ring focus-visible:bg-background focus-visible:outline-none";
</script>

{#if selectedTable}
  {@const table = selectedTable}
  <div class="flex h-full min-h-0 flex-col overflow-y-auto">
    <section class="space-y-3 border-b p-3" aria-label={messages.tableSettings}>
      <div class="flex items-center gap-2">
        <span
          aria-hidden="true"
          class="size-3 shrink-0 rounded-[3px]"
          style="background: var(--table-{table.color});"
        ></span>
        <h2 class="min-w-0 flex-1 truncate font-mono text-sm font-semibold">{table.name}</h2>
        <button
          type="button"
          class="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label={messages.locateTable(table.name)}
          onclick={() => editor.locateTable(table.id)}
        >
          <CrosshairIcon aria-hidden="true" class="size-3.5" />
        </button>
      </div>

      {#key table.id}
        <label class="block space-y-1">
          <span class="text-xs font-medium text-muted-foreground">{messages.tableName}</span>
          <input class="{fieldClass} font-mono" value={table.name} spellcheck="false" />
        </label>

        <fieldset class="space-y-1">
          <legend class="text-xs font-medium text-muted-foreground">{messages.tableColor}</legend>
          <div class="flex flex-wrap gap-1.5 pt-1">
            {#each tableColorNames as colorName (colorName)}
              <label
                class="relative flex size-6 cursor-pointer items-center justify-center rounded-md border has-checked:border-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
              >
                <input
                  type="radio"
                  name="table-color"
                  value={colorName}
                  checked={table.color === colorName}
                  class="sr-only"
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
          <span class="text-xs font-medium text-muted-foreground">{messages.tableComment}</span>
          <textarea class="{fieldClass} h-auto min-h-14 py-1.5" rows="2" value={table.comment ?? ""}
          ></textarea>
        </label>
      {/key}
    </section>

    <section class="border-b p-3" aria-labelledby="inspector-columns-heading">
      <div class="mb-2 flex items-center justify-between">
        <h3
          id="inspector-columns-heading"
          class="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
        >
          {messages.columns}
          <span class="ml-1 font-mono font-normal">{table.columns.length}</span>
        </h3>
        <button
          type="button"
          class="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-blueprint hover:bg-blueprint-soft"
        >
          <PlusIcon aria-hidden="true" class="size-3.5" />{messages.addColumn}
        </button>
      </div>

      <table class="w-full table-fixed border-separate border-spacing-0 text-left">
        <thead>
          <tr class="font-mono text-[11px] text-muted-foreground">
            <th scope="col" class="w-7 pb-1 font-normal"
              ><span class="sr-only">{messages.columnKey}</span></th
            >
            <th scope="col" class="pb-1 pl-1.5 font-normal">{messages.columnName}</th>
            <th scope="col" class="w-[38%] pb-1 pl-1.5 font-normal">{messages.columnType}</th>
            <th scope="col" class="w-9 pb-1 text-center font-normal" title={messages.nullable}
              >null</th
            >
          </tr>
        </thead>
        <tbody>
          {#each table.columns as column, index (`${table.id}.${column.name}`)}
            <tr class={index % 2 === 1 ? "bg-row-alternate" : ""}>
              <td class="rounded-l text-center">
                {#if column.key === "primary"}
                  <KeyRoundIcon
                    role="img"
                    aria-label={messages.primaryKey}
                    class="mx-auto size-3 text-key"
                  />
                {:else if column.key === "foreign"}
                  <LinkIcon
                    role="img"
                    aria-label={messages.foreignKey}
                    class="mx-auto size-3 text-blueprint"
                  />
                {/if}
              </td>
              <td>
                <input
                  class={cellInputClass}
                  value={column.name}
                  spellcheck="false"
                  aria-label={messages.columnNameOf(column.name)}
                />
              </td>
              <td>
                <input
                  class="{cellInputClass} text-muted-foreground"
                  value={column.type}
                  spellcheck="false"
                  aria-label={messages.columnTypeOf(column.name)}
                />
              </td>
              <td class="rounded-r text-center">
                <input
                  type="checkbox"
                  checked={column.isNullable ?? false}
                  class="size-3.5 accent-(--blueprint)"
                  aria-label={messages.columnNullableOf(column.name)}
                />
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </section>

    <section class="p-3" aria-labelledby="inspector-indexes-heading">
      <h3
        id="inspector-indexes-heading"
        class="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
      >
        {messages.indexes}
        <span class="ml-1 font-mono font-normal">{table.indexes.length}</span>
      </h3>
      {#if table.indexes.length === 0}
        <p class="text-sm text-muted-foreground">{messages.noIndexes}</p>
      {:else}
        <ul class="space-y-1">
          {#each table.indexes as tableIndex (tableIndex.name)}
            <li
              class="flex items-center gap-2 rounded-md border bg-card px-2 py-1.5 font-mono text-[12px]"
            >
              <ListTreeIcon aria-hidden="true" class="size-3.5 shrink-0 text-blueprint" />
              <span class="min-w-0 flex-1 truncate">{tableIndex.name}</span>
              <span class="text-muted-foreground">({tableIndex.columns.join(", ")})</span>
              {#if tableIndex.isUnique}
                <span
                  class="rounded border border-blueprint/40 px-1 text-[10px] text-blueprint uppercase"
                >
                  {messages.unique}
                </span>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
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
