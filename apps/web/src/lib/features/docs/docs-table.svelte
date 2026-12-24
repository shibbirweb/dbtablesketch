<script lang="ts">
  // A table's page (DC-02): all the diagram says about it, as text. An address that names a column
  // brings its row into view and marks it until the next click (DC-04.2).
  import LocateIcon from "@lucide/svelte/icons/locate";
  import { onMount } from "svelte";

  import { afterNavigate } from "$app/navigation";
  import { page } from "$app/state";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { showOnCanvasAddress } from "#lib/features/shell/show-on-canvas-address.ts";
  import { docsMessages } from "#lib/i18n/docs-messages.ts";
  import { messages } from "#lib/i18n/en.ts";

  import CopyLinkButton from "./copy-link-button.svelte";
  import { docsTableAddress, readDocsColumnName } from "./docs-addresses.ts";
  import DocsColumnRow from "./docs-column-row.svelte";
  import { shownDocsName, type DocsTable } from "./docs-description.ts";
  import DocsRelationships from "./docs-relationships.svelte";

  type Props = {
    table: DocsTable;
    docsAddress: string;
    /** Where the diagram's canvas is, resolved; null leaves Show on canvas out. */
    diagramAddress: string | null;
  };

  let { table, docsAddress, diagramAddress }: Props = $props();

  /** The first column of each name, which its link leads to. */
  const columnIdsByName = $derived(
    new Map(table.columns.toReversed().map(({ id, name }) => [name, id])),
  );
  const linkedColumnName = $derived(readDocsColumnName(page.url.hash));
  /** Forgotten at the next click, until the address names a column again. */
  let markedColumnId = $derived(
    linkedColumnName === null ? undefined : columnIdsByName.get(linkedColumnName),
  );

  const elementIdOf = (columnName: string) => `column-${columnName}`;

  // The router scrolls to a link that is followed, but a page opened at one had no rows yet.
  onMount(() => {
    if (linkedColumnName !== null) {
      document.getElementById(elementIdOf(linkedColumnName))?.scrollIntoView();
    }
  });

  // The search can open the column the address names already, whose mark a click has taken.
  afterNavigate(() => {
    markedColumnId = linkedColumnName === null ? undefined : columnIdsByName.get(linkedColumnName);
  });

  /** Runs before the router sees the click, so the column of a followed link is marked after it. */
  function forgetMark(event: MouseEvent) {
    const link = event.target instanceof Element ? event.target.closest("a") : null;
    if (link?.href !== page.url.href) {
      markedColumnId = undefined;
    }
  }

  const facts = $derived([
    ...(table.schemaName === null ? [] : [{ label: docsMessages.schema, text: table.schemaName }]),
    ...(table.groupName === null ? [] : [{ label: docsMessages.group, text: table.groupName }]),
  ]);
  const { columnFields, indexFields, checkFields } = docsMessages;
  const sectionHeadingClass = "text-xl font-semibold tracking-tight";
  const scrollerClass = "mt-3 overflow-x-auto rounded-lg border bg-card";
  const headerCellClass = "px-3 py-2 font-medium whitespace-nowrap";
  const cellClass = "px-3 py-2 wrap-anywhere";
</script>

<svelte:window onclickcapture={forgetMark} />

{#if linkedColumnName !== null && !columnIdsByName.has(linkedColumnName)}
  <p class="mb-6 rounded-lg border bg-card px-4 py-3 wrap-anywhere" data-docs-no-column>
    {docsMessages.noColumnNamed(linkedColumnName, shownDocsName(table))}
  </p>
{/if}

<div class="group flex items-center gap-2">
  <h1 class="min-w-0 font-mono text-3xl font-semibold tracking-tight wrap-anywhere">
    {shownDocsName(table)}
  </h1>
  <CopyLinkButton address={docsTableAddress(docsAddress, table)} name={shownDocsName(table)} />
  {#if diagramAddress !== null}
    <Button
      variant="outline"
      size="sm"
      class="ml-auto"
      href={showOnCanvasAddress(diagramAddress, table.id)}
    >
      <LocateIcon aria-hidden="true" />{docsMessages.showOnCanvas}
    </Button>
  {/if}
</div>
{#if facts.length > 0}
  <dl class="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm" data-docs-facts>
    {#each facts as { label, text } (label)}
      <div class="flex gap-1.5">
        <dt class="text-muted-foreground">{label}</dt>
        <dd class="wrap-anywhere">{text}</dd>
      </div>
    {/each}
  </dl>
{/if}
{#if table.comment !== ""}
  <p class="mt-4 wrap-anywhere whitespace-pre-line" data-docs-table-comment>{table.comment}</p>
{/if}

{#snippet headerCell(label: string)}
  <th scope="col" class={headerCellClass}>{label}</th>
{/snippet}

<section aria-labelledby="docs-columns-heading" class="mt-10">
  <h2 id="docs-columns-heading" class={sectionHeadingClass}>{docsMessages.columns}</h2>
  {#if table.columns.length > 0}
    <!-- A wide table scrolls in here; its links and buttons take the focus. -->
    <div class={scrollerClass}>
      <table class="w-full text-sm" aria-labelledby="docs-columns-heading">
        <thead class="border-b text-left text-muted-foreground">
          <tr>
            {@render headerCell(columnFields.name)}
            <th scope="col"><span class="sr-only">{columnFields.link}</span></th>
            {@render headerCell(columnFields.type)}
            {@render headerCell(columnFields.nullable)}
            {@render headerCell(columnFields.default)}
            {@render headerCell(columnFields.key)}
            {@render headerCell(columnFields.attributes)}
            {@render headerCell(columnFields.comment)}
          </tr>
        </thead>
        <tbody class="divide-y">
          {#each table.columns as column (column.id)}
            <DocsColumnRow
              {table}
              {column}
              {docsAddress}
              {diagramAddress}
              elementId={columnIdsByName.get(column.name) === column.id
                ? elementIdOf(column.name)
                : undefined}
              isLinked={column.id === markedColumnId}
            />
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <p class="mt-3 text-muted-foreground">{docsMessages.noColumns}</p>
  {/if}
</section>

{#if table.indexes.length > 0}
  <section aria-labelledby="docs-indexes-heading" class="mt-10">
    <h2 id="docs-indexes-heading" class={sectionHeadingClass}>{docsMessages.indexes}</h2>
    <div class={scrollerClass}>
      <table class="w-full text-sm" aria-labelledby="docs-indexes-heading">
        <thead class="border-b text-left text-muted-foreground">
          <tr>
            {@render headerCell(indexFields.name)}
            {@render headerCell(indexFields.columns)}
            {@render headerCell(indexFields.kind)}
            {@render headerCell(indexFields.method)}
          </tr>
        </thead>
        <tbody class="divide-y">
          {#each table.indexes as index (index.id)}
            <tr class="align-top" data-docs-index={index.id}>
              <td class={cellClass}>
                {@render constraintName(index.name)}
                {#if index.comment !== ""}
                  <p class="mt-0.5 whitespace-pre-line text-muted-foreground">{index.comment}</p>
                {/if}
              </td>
              <td class="font-mono {cellClass}">{index.parts.join(", ")}</td>
              <td class={cellClass}>{messages.indexEditing.kinds[index.kind]}</td>
              <td class="font-mono {cellClass}">{index.method ?? ""}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>
{/if}

{#if table.checks.length > 0}
  <section aria-labelledby="docs-checks-heading" class="mt-10">
    <h2 id="docs-checks-heading" class={sectionHeadingClass}>{docsMessages.checks}</h2>
    <div class={scrollerClass}>
      <table class="w-full text-sm" aria-labelledby="docs-checks-heading">
        <thead class="border-b text-left text-muted-foreground">
          <tr>
            {@render headerCell(checkFields.name)}
            {@render headerCell(checkFields.expression)}
            {@render headerCell(checkFields.column)}
          </tr>
        </thead>
        <tbody class="divide-y">
          {#each table.checks as check (check.id)}
            <tr class="align-top" data-docs-check={check.id}>
              <td class={cellClass}>{@render constraintName(check.name)}</td>
              <td class="font-mono whitespace-pre-line {cellClass}">{check.expression}</td>
              <td class="font-mono {cellClass}">{check.columnName ?? ""}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>
{/if}

{#snippet constraintName(name: string | null)}
  {#if name}
    <span class="font-mono">{name}</span>
  {:else}
    <span class="text-muted-foreground">{messages.indexEditing.generatedName}</span>
  {/if}
{/snippet}

{#if table.references.length > 0}
  <DocsRelationships
    headingId="docs-references-heading"
    heading={docsMessages.references}
    relationships={table.references}
    {docsAddress}
  />
{/if}
{#if table.referencedBy.length > 0}
  <DocsRelationships
    headingId="docs-referenced-by-heading"
    heading={docsMessages.referencedBy}
    relationships={table.referencedBy}
    isReferencedBy
    {docsAddress}
  />
{/if}
