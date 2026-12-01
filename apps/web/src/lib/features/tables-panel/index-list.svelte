<script lang="ts">
  // A table's index section in the Tables list (IX-03.1), under its columns: composite indexes,
  // primary keys and unique keys, and indexes with a method, hidden while there are none. A row
  // is dragged by its grip to a new place: the others move aside to show where it will land, and
  // the drop is one `index.move`. Add index (Ctrl/Cmd+') opens a new row where two or more
  // columns, in order, and a type are picked before it is added (IX-02.1).
  import type { Id, Table } from "@dbtablesketch/core-protocol";

  import { useIndexActions } from "#lib/commands/index-actions.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";

  import IndexRow from "./index-row.svelte";
  import { indexKinds, listedIndexes, type IndexKind } from "./index-section.ts";
  import { RowReorderDrag } from "./row-reorder-drag.svelte.ts";

  let { table }: { table: Table } = $props();

  const actions = useIndexActions();
  const labels = messages.indexEditing;
  const indexes = $derived(listedIndexes(table));
  const isDraftOpen = $derived(actions.draftTableId === table.id);

  let indexList = $state<HTMLUListElement | null>(null);
  const indexDrag = new RowReorderDrag(":scope > [data-index-editor]", (indexId, toIndex) => {
    const index = table.indexes.find((candidate) => candidate.id === indexId);
    if (index) {
      void actions.moveIndex(table, index, toIndex);
    }
  });

  // The new index row's choices, kept here until Add.
  let draftKind = $state<IndexKind>("index");
  let draftColumnIds = $state<Id[]>([]);
  let draftSection = $state<HTMLElement | null>(null);

  $effect(() => {
    if (isDraftOpen && draftSection) {
      draftColumnIds = [];
      draftKind = "index";
      draftSection.scrollIntoView({ block: "nearest" });
      draftSection.querySelector<HTMLElement>("select")?.focus();
    }
  });

  function toggleDraftColumn(columnId: Id) {
    draftColumnIds = draftColumnIds.includes(columnId)
      ? draftColumnIds.filter((pickedId) => pickedId !== columnId)
      : [...draftColumnIds, columnId];
  }

  const fieldClass =
    "h-8 min-w-0 rounded-md border bg-background px-1 text-[12.5px] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 focus-visible:outline-none";
</script>

{#if indexes.length > 0 || isDraftOpen}
  <section class="mt-3 pr-2 pl-0.5" aria-label={labels.section(table.name)} data-index-section>
    <h3 class="mb-1 pl-4 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
      {messages.indexes}
    </h3>
    {#if indexes.length > 0}
      <ul
        bind:this={indexList}
        class="relative space-y-1.5"
        aria-label={labels.section(table.name)}
      >
        {#each indexes as index, listedPosition (index.id)}
          <IndexRow
            {table}
            {index}
            {listedPosition}
            listedCount={indexes.length}
            isDragged={indexDrag.rowId === index.id}
            isDragging={indexDrag.rowId !== null}
            shiftY={indexDrag.shiftOf(listedPosition, index.id)}
            onGripPointerDown={(event) => {
              if (indexList && actions.isEditable) {
                indexDrag.start(event, indexList, index.id, listedPosition);
              }
            }}
          />
        {/each}
        {#if indexDrag.rowId}
          <li
            role="presentation"
            aria-hidden="true"
            data-index-drop-slot
            class="pointer-events-none absolute right-0 left-0 rounded-md border border-dashed border-blueprint/60 bg-blueprint-soft/40"
            style="top: {indexDrag.slot.top}px; height: {indexDrag.slot.height}px;"
          ></li>
        {/if}
      </ul>
    {/if}

    {#if isDraftOpen}
      <!-- Escape anywhere in the new row closes it; its controls handle their own keys. -->
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <div
        bind:this={draftSection}
        role="group"
        aria-label={labels.newIndex}
        class="mt-2 ml-4 rounded-md border border-dashed border-blueprint/60 p-2"
        data-index-draft
        onkeydown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            actions.closeDraft();
          }
        }}
      >
        <div class="flex items-center gap-2">
          <select
            class={fieldClass}
            aria-label={labels.kindOf(labels.newIndex)}
            bind:value={draftKind}
          >
            {#each indexKinds as kind (kind)}
              <option value={kind}>{labels.kinds[kind]}</option>
            {/each}
          </select>
          <span class="truncate font-mono text-[12px] text-muted-foreground">
            ({draftColumnIds
              .map((columnId) => table.columns.find((column) => column.id === columnId)?.name)
              .join(", ")})
          </span>
        </div>
        <div role="group" aria-label={labels.newIndexColumns} class="mt-2 flex flex-wrap gap-1">
          {#each table.columns as column (column.id)}
            <button
              type="button"
              aria-pressed={draftColumnIds.includes(column.id)}
              class="rounded border px-1.5 py-0.5 font-mono text-[12px] text-muted-foreground hover:border-blueprint/50 aria-pressed:border-blueprint aria-pressed:bg-blueprint-soft aria-pressed:text-foreground"
              onclick={() => toggleDraftColumn(column.id)}
            >
              {column.name}
            </button>
          {/each}
        </div>
        <div class="mt-2 flex items-center justify-end gap-2">
          {#if draftColumnIds.length < 2}
            <span class="mr-auto text-[11.5px] text-muted-foreground">{labels.pickTwoColumns}</span>
          {/if}
          <button
            type="button"
            class="h-7 rounded-md px-2 text-xs hover:bg-accent"
            onclick={() => actions.closeDraft()}
          >
            {labels.cancel}
          </button>
          <button
            type="button"
            class="h-7 rounded-md bg-primary px-2.5 text-xs font-medium text-primary-foreground hover:bg-primary/85 disabled:pointer-events-none disabled:opacity-40"
            disabled={draftColumnIds.length < 2 || !actions.isEditable}
            onclick={() => void actions.addIndex(table, draftKind, draftColumnIds)}
          >
            {labels.add}
          </button>
        </div>
      </div>
    {/if}
  </section>
{/if}
