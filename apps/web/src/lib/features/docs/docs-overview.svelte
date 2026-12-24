<script lang="ts">
  // The docs' first page (DC-01.1, DC-01.2): what the diagram is and has, every table by schema and
  // group with the first line of its comment, and the enums with the columns that use them. Names and
  // comments are shown as they are written, never as HTML or Markdown.
  import { docsMessages } from "#lib/i18n/docs-messages.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { docsColumnAddress, docsTableAddress } from "./docs-addresses.ts";
  import { shownDocsName, type DocsDescription } from "./docs-description.ts";

  type Props = { description: DocsDescription; docsAddress: string };

  let { description, docsAddress }: Props = $props();

  const facts = $derived([
    messages.dialectNames[description.dialect],
    docsMessages.tableCount(description.counts.tables),
    docsMessages.columnCount(description.counts.columns),
    docsMessages.relationshipCount(description.counts.relationships),
  ]);
  const linkClass =
    "rounded-sm font-mono text-sm text-blueprint underline-offset-4 wrap-anywhere hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none";
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the addresses are given resolved -->
<h1 class="text-3xl font-semibold tracking-tight wrap-anywhere">{description.name}</h1>
<ul
  aria-label={docsMessages.facts}
  class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground"
>
  {#each facts as fact (fact)}
    <li>{fact}</li>
  {/each}
</ul>
{#if description.description !== ""}
  <p class="mt-4 wrap-anywhere whitespace-pre-line" data-docs-description>
    {description.description}
  </p>
{/if}

<section aria-labelledby="docs-tables-heading" class="mt-10">
  <h2 id="docs-tables-heading" class="text-xl font-semibold tracking-tight">
    {docsMessages.tables}
  </h2>
  {#each description.sections as section (section.id)}
    {#if section.schemaName !== null}
      <h3 class="mt-6 font-mono text-lg font-semibold wrap-anywhere" data-docs-schema>
        {section.schemaName}
      </h3>
    {/if}
    {#each section.groups as group (group.id)}
      <!-- Tables without a group need a heading only beside a group's. -->
      {#if group.name !== null || section.groups.length > 1}
        <svelte:element
          this={section.schemaName === null ? "h3" : "h4"}
          class="mt-6 font-medium wrap-anywhere"
          data-docs-group>{group.name ?? docsMessages.noGroup}</svelte:element
        >
      {/if}
      <ul class="mt-3 divide-y rounded-lg border bg-card">
        {#each group.tables as table (table.id)}
          <li class="px-4 py-2.5" data-docs-table={table.id}>
            <div class="flex items-baseline justify-between gap-4">
              <a href={docsTableAddress(docsAddress, table)} class={linkClass}
                >{shownDocsName(table)}</a
              >
              <span class="shrink-0 text-xs text-muted-foreground">
                {docsMessages.columnCount(table.columns.length)}
              </span>
            </div>
            {#if table.summary !== ""}
              <p class="mt-0.5 text-sm wrap-anywhere text-muted-foreground" data-docs-summary>
                {table.summary}
              </p>
            {/if}
          </li>
        {/each}
      </ul>
    {/each}
  {:else}
    <p class="mt-3 text-muted-foreground">{docsMessages.noTables}</p>
  {/each}
</section>

{#if description.enums.length > 0}
  <section aria-labelledby="docs-enums-heading" class="mt-10">
    <h2 id="docs-enums-heading" class="text-xl font-semibold tracking-tight">
      {docsMessages.enums}
    </h2>
    <ul class="mt-3 divide-y rounded-lg border bg-card">
      {#each description.enums as namedEnum (namedEnum.id)}
        <li class="px-4 py-3" data-docs-enum={namedEnum.id}>
          <h3 class="font-mono text-sm font-semibold wrap-anywhere">{namedEnum.name}</h3>
          {#if namedEnum.comment !== ""}
            <p class="mt-0.5 text-sm wrap-anywhere whitespace-pre-line text-muted-foreground">
              {namedEnum.comment}
            </p>
          {/if}
          {#if namedEnum.values.length > 0}
            <ol
              aria-label={docsMessages.valuesOf(namedEnum.name)}
              class="mt-2 flex flex-wrap gap-1.5"
            >
              {#each namedEnum.values as value, position (position)}
                <li class="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs wrap-anywhere">
                  {value}
                </li>
              {/each}
            </ol>
          {:else}
            <p class="mt-2 text-sm text-muted-foreground">{docsMessages.noValues}</p>
          {/if}
          {#if namedEnum.usedBy.length > 0}
            <p class="mt-2 text-sm text-muted-foreground">{docsMessages.usedBy}</p>
            <ul class="flex flex-wrap gap-x-4 gap-y-1" data-docs-used-by>
              {#each namedEnum.usedBy as { table, columnName }, position (position)}
                <li>
                  <a href={docsColumnAddress(docsAddress, table, columnName)} class={linkClass}
                    >{shownDocsName(table)}.{columnName}</a
                  >
                </li>
              {/each}
            </ul>
          {:else}
            <p class="mt-2 text-sm text-muted-foreground">{docsMessages.notUsed}</p>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}
<!-- eslint-enable svelte/no-navigation-without-resolve -->
