<script lang="ts">
  // The selected table of a diagram that is only looked at (SH-01.5): what the Inspector and the
  // Tables list say of it, as text, with nothing to type in or change. It is read from the core for
  // the selected table and again when the page draws a newer save.
  import type { Table, TableRender } from "@dbtablesketch/core-protocol";
  import KeyRoundIcon from "@lucide/svelte/icons/key-round";
  import LinkIcon from "@lucide/svelte/icons/link";
  import XIcon from "@lucide/svelte/icons/x";

  import SchemaPrefixedName from "#lib/features/canvas-ui/schema-prefixed-name.svelte";
  import type { TableCardColumn } from "#lib/features/canvas-ui/table-card/table-card-model.ts";
  import { cardColumnOf } from "#lib/features/canvas/table-card-values.ts";
  import { tableColorStyle } from "#lib/features/canvas/table-colors.ts";
  import { indexLabel } from "#lib/features/tables-panel/index-section.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import type { CoreSession } from "#lib/state/core-session.svelte.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";

  let { session }: { session: CoreSession } = $props();

  const labels = sharingMessages.table;
  const index = useDiagramIndex();
  const selection = useSelectionState();

  const selectedTable = $derived.by(() => {
    const [onlyId] = selection.selectedIds;
    const entry = onlyId && selection.selectedIds.length === 1 ? index.get(onlyId) : undefined;
    return entry?.kind === "table" ? entry : undefined;
  });
  const selectedTableId = $derived(selectedTable?.id);

  /** `drawn` has the columns as the canvas words them, `table` the indexes and checks. */
  let details = $state.raw<{ drawn: TableRender; table: Table } | null>(null);

  $effect(() => {
    // Counted up by every document opened, so a newer save is read too.
    void session.openCount;
    const tableId = selectedTableId;
    if (tableId === undefined) {
      details = null;
      return;
    }
    let isOutdated = false;
    void readDetails(tableId).then((read) => {
      if (!isOutdated) {
        details = read;
      }
    });
    return () => {
      isOutdated = true;
    };
  });

  async function readDetails(tableId: string) {
    try {
      const [render, { table }] = await Promise.all([
        session.renderScope({ ids: [tableId] }),
        session.objectDetail(tableId).then((detail) => {
          if (detail.kind !== "table") {
            throw new Error(`${tableId} is not a table`);
          }
          return detail;
        }),
      ]);
      const drawn = render.find(
        (data): data is TableRender & { kind: "table" } =>
          data.kind === "table" && data.id === tableId,
      );
      return drawn ? { drawn, table } : null;
    } catch {
      // Gone with a newer save: the selection forgets it.
      return null;
    }
  }

  /** What the card's badges and `?` say of a column, in words. */
  function attributesOf(column: TableCardColumn): string {
    return [
      ...(column.keyIcon ? [labels.keys[column.keyIcon]] : []),
      column.isNullable ? labels.nullable : labels.notNull,
      ...(column.isAutoIncrement ? [labels.autoIncrement] : []),
      ...(column.defaultValue === undefined ? [] : [labels.default(column.defaultValue)]),
      ...(column.checks ?? []).map((expression) => labels.check(expression)),
    ].join(", ");
  }

  function indexColumnsOf(table: Table, parts: Table["indexes"][number]["parts"]): string {
    return parts
      .map((part) =>
        "column_id" in part
          ? (table.columns.find((column) => column.id === part.column_id)?.name ?? "")
          : part.expression,
      )
      .join(", ");
  }

  const headingClass = "text-xs font-medium text-muted-foreground";
</script>

{#if selectedTable && details && details.table.id === selectedTable.id}
  {@const { drawn, table } = details}
  {@const group = selectedTable.group_id ? index.get(selectedTable.group_id) : undefined}
  <section
    aria-label={labels.panel}
    data-editor-region="selected-table"
    data-testid="shared-table-panel"
    class="flex w-72 shrink-0 flex-col border-l bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring max-sm:max-h-[45%] max-sm:w-full max-sm:border-t max-sm:border-l-0"
  >
    <div class="flex shrink-0 items-center gap-2 border-b px-3 py-2">
      <span
        aria-hidden="true"
        class="size-3 shrink-0 rounded-[3px]"
        style="background: {tableColorStyle(table.color)};"
      ></span>
      <h2 class="flex min-w-0 flex-1 font-mono text-sm font-semibold">
        <SchemaPrefixedName name={selectedTable.name} schemaName={selectedTable.schema_name} />
      </h2>
      <button
        type="button"
        class="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
        aria-label={labels.close}
        onclick={() => selection.clear()}
      >
        <XIcon aria-hidden="true" class="size-4" />
      </button>
    </div>

    <!-- Scrolled with the keyboard too, since nothing in it takes focus. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      role="group"
      aria-label={labels.detailsOf(table.name)}
      tabindex="0"
    >
      {#if group}
        <div>
          <h3 class={headingClass}>{labels.group}</h3>
          <p class="wrap-anywhere">{group.name}</p>
        </div>
      {/if}
      {#if table.comment}
        <div>
          <h3 class={headingClass}>{labels.comment}</h3>
          <p class="wrap-anywhere whitespace-pre-line">{table.comment}</p>
        </div>
      {/if}
      <div>
        <h3 class={headingClass}>{labels.columns}</h3>
        <ul class="divide-y">
          {#each drawn.columns.map(cardColumnOf) as column (column.id)}
            <li class="py-1.5" data-shared-column={column.name}>
              <div class="flex items-baseline gap-2">
                <span class="min-w-0 flex-1 font-mono wrap-anywhere">
                  {#if column.keyIcon === "primary"}
                    <KeyRoundIcon aria-hidden="true" class="inline size-3 text-key" />
                  {:else if column.keyIcon === "foreign"}
                    <LinkIcon aria-hidden="true" class="inline size-3 text-muted-foreground" />
                  {/if}
                  {column.name}
                </span>
                <span class="max-w-[55%] font-mono text-xs wrap-anywhere text-muted-foreground">
                  {column.typeText}
                </span>
              </div>
              <p class="text-xs wrap-anywhere text-muted-foreground">{attributesOf(column)}</p>
              {#if column.comment}
                <p class="text-xs wrap-anywhere whitespace-pre-line">{column.comment}</p>
              {/if}
            </li>
          {/each}
        </ul>
      </div>
      {#if table.indexes.length > 0}
        <div>
          <h3 class={headingClass}>{labels.indexes}</h3>
          <ul class="space-y-1.5">
            {#each table.indexes as tableIndex (tableIndex.id)}
              <li>
                <p class="font-mono text-xs wrap-anywhere">{indexLabel(table, tableIndex)}</p>
                <p class="text-xs wrap-anywhere text-muted-foreground">
                  {messages.indexEditing.kinds[tableIndex.kind]}
                  ({indexColumnsOf(table, tableIndex.parts)})
                </p>
              </li>
            {/each}
          </ul>
        </div>
      {/if}
      {#if table.checks.length > 0}
        <div>
          <h3 class={headingClass}>{labels.checks}</h3>
          <ul class="space-y-1.5">
            {#each table.checks as check (check.id)}
              <li class="font-mono text-xs wrap-anywhere">
                {check.name ? `${check.name}: ` : ""}{check.expression}
              </li>
            {/each}
          </ul>
        </div>
      {/if}
    </div>
  </section>
{/if}
