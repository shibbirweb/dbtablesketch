<script lang="ts">
  // A selected group's settings in the Inspector (GR-09.3, the design preview's), shared by both
  // editors: its name (saved when the field is left; an empty name keeps the old one), the 12
  // colors, its tables (each selects and locates its table) and Delete group, which keeps the
  // tables.
  import Trash2Icon from "@lucide/svelte/icons/trash-2";

  import { messages } from "#lib/i18n/en.ts";

  import { nameWithSchema } from "./name-with-schema.ts";
  import SchemaPrefixedName from "./schema-prefixed-name.svelte";

  import type { GroupColorChoice } from "./group-region.svelte";

  type Props = {
    id: string;
    name: string;
    /** A CSS color for the swatch beside the name. */
    color: string;
    colorName: string | undefined;
    colors: readonly GroupColorChoice[];
    tables: readonly {
      id: string;
      name: string;
      /** The schema shown before the name (DB-09.3). */
      schemaName?: string | null;
      color: string;
    }[];
    isEditable?: boolean;
    onRename: (name: string) => void;
    onColorChange: (colorName: string) => void;
    onLocate: (tableId: string) => void;
    onDelete: () => void;
  };

  let {
    id,
    name,
    color,
    colorName,
    colors,
    tables,
    isEditable = true,
    onRename,
    onColorChange,
    onLocate,
    onDelete,
  }: Props = $props();

  const fieldClass =
    "h-8 w-full rounded-md border bg-background px-2 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
</script>

<div class="flex h-full min-h-0 flex-col overflow-y-auto">
  <section class="space-y-4 p-3" aria-label={messages.groupSettings}>
    <div class="flex items-center gap-2">
      <span aria-hidden="true" class="size-3 shrink-0 rounded-[3px]" style="background: {color};"
      ></span>
      <h2 class="min-w-0 flex-1 truncate font-mono text-sm font-semibold">{name}</h2>
    </div>

    {#key `${id}-${name}`}
      <label class="block space-y-1">
        <span class="text-xs font-medium text-muted-foreground">{messages.groupName}</span>
        <input
          class="{fieldClass} font-mono"
          value={name}
          spellcheck="false"
          disabled={!isEditable}
          onchange={(event) => {
            onRename(event.currentTarget.value);
            event.currentTarget.value = name;
          }}
        />
      </label>
    {/key}

    <fieldset class="space-y-1" disabled={!isEditable}>
      <legend class="text-xs font-medium text-muted-foreground">{messages.groupColor}</legend>
      <div class="flex flex-wrap gap-1.5 pt-1">
        {#each colors as colorChoice (colorChoice.name)}
          <label
            class="relative flex size-7 cursor-pointer items-center justify-center rounded-md border has-checked:border-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
          >
            <input
              type="radio"
              name="group-color"
              value={colorChoice.name}
              checked={colorName === colorChoice.name}
              class="sr-only"
              onchange={() => onColorChange(colorChoice.name)}
            />
            <span class="sr-only">{colorChoice.label}</span>
            <span
              aria-hidden="true"
              class="size-4 rounded-[3px]"
              style="background: {colorChoice.swatch};"
            ></span>
          </label>
        {/each}
      </div>
    </fieldset>

    <section class="space-y-1" aria-label={messages.groupTables(tables.length)}>
      <h3 class="text-xs font-medium text-muted-foreground">
        {messages.groupTables(tables.length)}
      </h3>
      {#if tables.length === 0}
        <p class="text-sm text-muted-foreground">{messages.noGroupTables}</p>
      {:else}
        <ul class="space-y-0.5">
          {#each tables as table (table.id)}
            <li>
              <button
                type="button"
                class="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left font-mono text-sm hover:bg-accent"
                aria-label={messages.locateTable(nameWithSchema(table.name, table.schemaName))}
                onclick={() => onLocate(table.id)}
              >
                <span
                  aria-hidden="true"
                  class="size-2.5 shrink-0 rounded-[2px]"
                  style="background: {table.color};"
                ></span>
                <SchemaPrefixedName name={table.name} schemaName={table.schemaName} />
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <button
      type="button"
      class="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-destructive hover:bg-destructive/10 disabled:pointer-events-none disabled:opacity-40"
      disabled={!isEditable}
      onclick={onDelete}
    >
      <Trash2Icon aria-hidden="true" class="size-3.5" />{messages.deleteGroup}
    </button>
  </section>
</div>
