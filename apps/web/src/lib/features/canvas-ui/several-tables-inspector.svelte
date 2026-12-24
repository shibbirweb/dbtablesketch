<script lang="ts">
  // The Inspector with several tables selected (SE-06, SE-10, the design preview's): "N tables
  // selected", Arrange (align edges and centers, equal gaps for three or more), a Group field
  // that moves them all into a group or out of any group, their list (each locates its table) and
  // Delete N tables. Shared by both editors; the Group field shows when a canvas passes groups.
  import AlignCenterHorizontalIcon from "@lucide/svelte/icons/align-center-horizontal";
  import AlignCenterVerticalIcon from "@lucide/svelte/icons/align-center-vertical";
  import AlignEndHorizontalIcon from "@lucide/svelte/icons/align-end-horizontal";
  import AlignEndVerticalIcon from "@lucide/svelte/icons/align-end-vertical";
  import AlignHorizontalDistributeCenterIcon from "@lucide/svelte/icons/align-horizontal-distribute-center";
  import AlignStartHorizontalIcon from "@lucide/svelte/icons/align-start-horizontal";
  import AlignStartVerticalIcon from "@lucide/svelte/icons/align-start-vertical";
  import AlignVerticalDistributeCenterIcon from "@lucide/svelte/icons/align-vertical-distribute-center";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import type { Snippet } from "svelte";

  import { messages } from "#lib/i18n/en.ts";

  import { nameWithSchema } from "./name-with-schema.ts";
  import SchemaPrefixedName from "./schema-prefixed-name.svelte";

  import type { Alignment, DistributeAxis } from "./arrange-tables.ts";

  type Props = {
    tables: readonly {
      id: string;
      name: string;
      /** The schema shown before the name (DB-09.3). */
      schemaName?: string | null;
      color: string;
    }[];
    /** The Group field (GR-02): the groups, and the one all tables share ("none", "" for several). */
    groupField?: {
      groups: readonly { id: string; name: string }[];
      value: string;
      onChange: (groupId: string | undefined) => void;
    };
    /** The Schema field (DB-09.1), which sets the schema of them all. */
    schemaField?: Snippet;
    isEditable?: boolean;
    /** Whether the tables can be moved, also while the schema waits (CM-04.7). */
    canArrange?: boolean;
    onAlign: (alignment: Alignment) => void;
    onDistribute: (axis: DistributeAxis) => void;
    onLocate: (tableId: string) => void;
    onDelete: () => void;
  };

  let {
    tables,
    groupField,
    schemaField,
    isEditable = true,
    canArrange = isEditable,
    onAlign,
    onDistribute,
    onLocate,
    onDelete,
  }: Props = $props();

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
  const fieldClass =
    "h-8 w-full rounded-md border bg-background px-2 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
</script>

<div class="flex h-full min-h-0 flex-col overflow-y-auto">
  <section class="space-y-4 p-3" aria-label={messages.selectedTablesSettings}>
    <h2 class="text-sm font-semibold">{messages.tablesSelected(tables.length)}</h2>

    <div class="space-y-1" role="group" aria-label={messages.arrange.title}>
      <span class="text-xs font-medium text-muted-foreground">{messages.arrange.title}</span>
      <div class="flex flex-wrap gap-1 pt-0.5">
        {#each alignButtons as { alignment, icon: AlignIcon } (alignment)}
          <button
            type="button"
            class={arrangeButton}
            aria-label={messages.arrange.align[alignment]}
            title={messages.arrange.align[alignment]}
            disabled={!canArrange}
            onclick={() => onAlign(alignment)}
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
            title={tables.length < 3
              ? messages.arrange.distributeNeedsThree
              : messages.arrange.distribute[axis]}
            disabled={tables.length < 3 || !canArrange}
            onclick={() => onDistribute(axis)}
          >
            <DistributeIcon aria-hidden="true" class="size-4" />
          </button>
        {/each}
      </div>
    </div>

    {#if groupField}
      {@const field = groupField}
      <label class="block space-y-1">
        <span class="text-xs font-medium text-muted-foreground">{messages.tableGroup}</span>
        <select
          class={fieldClass}
          value={field.value}
          disabled={!isEditable}
          onchange={(event) => {
            const choice = event.currentTarget.value;
            field.onChange(choice === "none" ? undefined : choice);
          }}
        >
          {#if field.value === ""}
            <option value="" disabled>{messages.severalGroups}</option>
          {/if}
          {#each field.groups as group (group.id)}
            <option value={group.id}>{group.name}</option>
          {/each}
          <option value="none">{messages.noGroup}</option>
        </select>
      </label>
    {/if}

    {@render schemaField?.()}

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

    <button
      type="button"
      class="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-destructive hover:bg-destructive/10 disabled:pointer-events-none disabled:opacity-40"
      disabled={!isEditable}
      onclick={onDelete}
    >
      <Trash2Icon aria-hidden="true" class="size-3.5" />{messages.deleteTables(tables.length)}
    </button>
  </section>
</div>
