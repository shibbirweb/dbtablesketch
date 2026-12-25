<script lang="ts">
  // The docs of a diagram (DC-01), wherever they are shown: the caller gives the document and the two
  // addresses, and nothing else differs between a diagram's own docs, the shared ones, an embed and
  // the design preview. It reads only: nothing here changes the diagram.
  import { tick, untrack, type Snippet } from "svelte";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";

  import type { Diagram } from "@dbtablesketch/core-protocol";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { docsMessages } from "#lib/i18n/docs-messages.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { readDocsTableName } from "./docs-addresses.ts";
  import {
    describeDocsInTasks,
    findDocsTable,
    shownDocsName,
    type DocsDescription,
  } from "./docs-description.ts";
  import DocsFrame from "./docs-frame.svelte";
  import DocsOverview from "./docs-overview.svelte";
  import DocsSearchDialog from "./docs-search-dialog.svelte";
  import DocsSearchField from "./docs-search-field.svelte";
  import DocsTablePage from "./docs-table.svelte";
  import { nextTask } from "#lib/state/next-task.ts";
  import { keepUnchangedDocs } from "./keep-unchanged-docs.ts";

  type Props = {
    readDocument: () => Promise<Diagram>;
    /** Another one when the document has changed: it is read again, and the page stays meanwhile. */
    documentVersion?: string;
    /** The overview's address, resolved; the tables' are below it. */
    docsAddress: string;
    /**
     * Where Back to diagram and Show on canvas lead, resolved; null leaves both out, as in an embed,
     * where nothing else of the app may be reached.
     */
    diagramAddress: string | null;
    /** In an embed, the overview of the same docs in the app, resolved; it opens in a new tab. */
    inAppDocsAddress?: string;
    /** Shown until the document is there: null while it opens, then why it could not be read. */
    unopened: Snippet<[Error | null]>;
  };

  let {
    readDocument,
    documentVersion,
    docsAddress,
    diagramAddress,
    inAppDocsAddress,
    unopened,
  }: Props = $props();

  let description = $state.raw<DocsDescription | null>(null);
  let problem = $state.raw<Error | null>(null);

  /** The table the address names; null on the overview. */
  const tableName = $derived(readDocsTableName(docsAddress, page.url.pathname));
  const table = $derived(
    description === null || tableName === null ? null : findDocsTable(description, tableName),
  );
  const title = $derived.by(() => {
    if (description === null) {
      return docsMessages.bar;
    }
    const docsTitle = docsMessages.pageTitle(description.name);
    return tableName === null ? docsTitle : `${shownDocsName(tableName)} | ${docsTitle}`;
  });

  let lastReading = 0;

  /** Tells the speed tests when a step of taking in a document ended. */
  const markStep = (step: string) => performance.mark(`docs-${step}`);

  /** Reading, describing, comparing and drawing a large diagram are a task each (DC-01.6). */
  async function openDocument() {
    lastReading += 1;
    const reading = lastReading;
    try {
      const document = await readDocument();
      markStep("read");
      await nextTask();
      const described = await describeDocsInTasks(document);
      markStep("described");
      await nextTask();
      const kept = await keepUnchangedDocs(description, described);
      markStep("compared");
      await nextTask();
      if (reading === lastReading) {
        description = kept;
        await tick();
        markStep("drawn");
      }
    } catch (error) {
      if (reading === lastReading) {
        problem = error as Error;
      }
    }
  }

  $effect(() => {
    void documentVersion;
    untrack(() => void openDocument());
    return () => (lastReading += 1);
  });

  function openAddress(address: string) {
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- given resolved
    void goto(address);
  }
</script>

<svelte:head>
  <title>{title} | {messages.appName}</title>
</svelte:head>

{#if description === null}
  {@render unopened(problem)}
{:else}
  <!-- A snippet does not see that the description is there. -->
  {@const searchedDescription = description}
  <DocsFrame {description} {docsAddress} {diagramAddress} {inAppDocsAddress} shownTable={table}>
    {#snippet search()}
      <DocsSearchDialog description={searchedDescription} {docsAddress} onOpen={openAddress} />
    {/snippet}
    {#if tableName === null}
      <DocsOverview {description} {docsAddress} />
    {:else if table === null}
      <h1 id="docs-no-table" class="text-2xl font-semibold tracking-tight wrap-anywhere">
        {docsMessages.noTableNamed(shownDocsName(tableName))}
      </h1>
      <p class="mt-3 text-muted-foreground">{docsMessages.noTableNamedText}</p>
      <div class="mt-6 rounded-lg border bg-card">
        <DocsSearchField
          {description}
          {docsAddress}
          describedBy="docs-no-table"
          onOpen={openAddress}
        />
      </div>
      <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- given resolved -->
      <Button href={docsAddress} class="mt-6">{docsMessages.toOverview}</Button>
    {:else}
      {#key table.id}
        <DocsTablePage {table} {docsAddress} {diagramAddress} />
      {/key}
    {/if}
  </DocsFrame>
{/if}
