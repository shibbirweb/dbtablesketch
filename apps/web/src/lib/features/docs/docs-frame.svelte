<script lang="ts">
  // What every page of the docs has around it: the bar with the diagram's name and the way back to
  // it, and the list of tables, beside the page on a wide screen and behind a button on a narrow one.
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import ExternalLinkIcon from "@lucide/svelte/icons/external-link";
  import ListIcon from "@lucide/svelte/icons/list";
  import type { Snippet } from "svelte";

  import { ThemeToggle } from "@dbtablesketch/ui/components/theme/index.js";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { docsMessages } from "#lib/i18n/docs-messages.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { docsTableAddress } from "./docs-addresses.ts";
  import { shownDocsName, type DocsDescription, type DocsTable } from "./docs-description.ts";
  import DownloadPdfButton from "./download-pdf-button.svelte";
  import DocsSteppedList from "./docs-stepped-list.svelte";
  import { rowsAtOnce } from "./list-steps.ts";

  type Props = {
    description: DocsDescription;
    docsAddress: string;
    /** Null leaves Back to diagram out. */
    diagramAddress: string | null;
    /** The same docs in the app, for an embed, which has the visitor's system's theme. */
    inAppDocsAddress?: string;
    /** The table whose page is shown; null on the overview. */
    shownTable: DocsTable | null;
    /** The search's button, in the bar. */
    search: Snippet;
    children: Snippet;
  };

  let {
    description,
    docsAddress,
    diagramAddress,
    inAppDocsAddress,
    shownTable,
    search,
    children,
  }: Props = $props();

  /** In pixels: every link is one line. */
  const tableLinkHeight = 28;

  /** Only a narrow screen hides the list. */
  let isTableListOpen = $state(false);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the addresses are given resolved -->
<div class="flex min-h-dvh flex-col" data-docs-frame>
  <header
    aria-label={docsMessages.bar}
    class="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-card px-3 sm:gap-3 sm:px-4"
  >
    {#if diagramAddress !== null}
      <Button
        variant="ghost"
        size="sm"
        href={diagramAddress}
        aria-label={docsMessages.backToDiagram}
      >
        <ArrowLeftIcon aria-hidden="true" />
        <span class="hidden sm:inline">{docsMessages.backToDiagram}</span>
      </Button>
    {/if}
    <a
      href={docsAddress}
      class="min-w-0 truncate font-semibold tracking-tight underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      data-docs-name>{description.name}</a
    >
    <div class="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
      {@render search()}
      <!-- Not in an embed: the page around it may not let a frame download, and Open in the app has it. -->
      {#if description.tables.length > 0 && inAppDocsAddress === undefined}
        <DownloadPdfButton {description} />
      {/if}
      {#if description.tables.length > 0}
        <Button
          variant="outline"
          size="sm"
          class="lg:hidden"
          aria-expanded={isTableListOpen}
          aria-controls="docs-table-list"
          onclick={() => (isTableListOpen = !isTableListOpen)}
        >
          <ListIcon aria-hidden="true" />{docsMessages.tables}
        </Button>
      {/if}
      {#if inAppDocsAddress === undefined}
        <ThemeToggle label={messages.toggleTheme} />
      {:else}
        <Button
          variant="ghost"
          size="sm"
          href={shownTable === null
            ? inAppDocsAddress
            : docsTableAddress(inAppDocsAddress, shownTable)}
          target="_blank"
          rel="noopener"
          aria-label={docsMessages.openInApp}
          title={docsMessages.openInApp}
        >
          <ExternalLinkIcon aria-hidden="true" />
          <span class="hidden sm:inline">{docsMessages.openInApp}</span>
        </Button>
      {/if}
    </div>
  </header>

  <div class="flex flex-1 flex-col lg:flex-row">
    {#if description.tables.length > 0}
      <nav
        id="docs-table-list"
        aria-label={docsMessages.tableList}
        class="max-h-[60dvh] shrink-0 overflow-y-auto border-b bg-card p-3 lg:sticky lg:top-14 lg:block lg:h-[calc(100dvh-3.5rem)] lg:max-h-none lg:w-64 lg:border-r lg:border-b-0 {isTableListOpen
          ? 'block'
          : 'hidden'}"
      >
        <!-- Drawn after the page itself, which is what a person came for (DC-01.6). -->
        <DocsSteppedList
          rows={description.tables}
          rowsBefore={rowsAtOnce}
          estimateHeight={() => tableLinkHeight}
        >
          {#snippet row(table)}
            <li>
              <a
                href={docsTableAddress(docsAddress, table)}
                aria-current={table.id === shownTable?.id ? "page" : undefined}
                onclick={() => (isTableListOpen = false)}
                class="block truncate rounded-md px-2 py-1 font-mono text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none focus-visible:ring-inset aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
                >{shownDocsName(table)}</a
              >
            </li>
          {/snippet}
        </DocsSteppedList>
      </nav>
    {/if}
    <main class="min-w-0 flex-1 px-4 py-8 sm:px-8">
      <div class="mx-auto w-full max-w-4xl">
        {@render children()}
      </div>
    </main>
  </div>
</div>

<!-- eslint-enable svelte/no-navigation-without-resolve -->

<style>
  /* What is scrolled to, by a column's link or by the keyboard, stops below the bar. */
  :global(html:has([data-docs-frame])) {
    scroll-padding-top: 5rem;
  }
</style>
