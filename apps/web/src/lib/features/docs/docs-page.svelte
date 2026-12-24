<script lang="ts">
  // The docs of a diagram (DC-01), wherever they are shown: the caller gives the document and the two
  // addresses, and nothing else differs between a diagram's own docs, the shared ones, an embed and
  // the design preview. It reads only: nothing here changes the diagram.
  import { onMount, type Snippet } from "svelte";

  import type { Diagram } from "@dbtablesketch/core-protocol";

  import { docsMessages } from "#lib/i18n/docs-messages.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { describeDocs, type DocsDescription } from "./docs-description.ts";
  import DocsFrame from "./docs-frame.svelte";
  import DocsOverview from "./docs-overview.svelte";

  type Props = {
    readDocument: () => Promise<Diagram>;
    /** The overview's address, resolved; the tables' are below it. */
    docsAddress: string;
    /** Where Back to diagram leads, resolved. */
    diagramAddress: string;
    /** Shown until the document is there: null while it opens, then why it could not be read. */
    unopened: Snippet<[Error | null]>;
  };

  let { readDocument, docsAddress, diagramAddress, unopened }: Props = $props();

  let description = $state.raw<DocsDescription | null>(null);
  let problem = $state.raw<Error | null>(null);

  onMount(() => {
    readDocument().then(
      (document) => (description = describeDocs(document)),
      (error: Error) => (problem = error),
    );
  });
</script>

<svelte:head>
  <title>
    {description === null ? docsMessages.bar : docsMessages.pageTitle(description.name)} | {messages.appName}
  </title>
</svelte:head>

{#if description === null}
  {@render unopened(problem)}
{:else}
  <DocsFrame {description} {docsAddress} {diagramAddress}>
    <DocsOverview {description} {docsAddress} />
  </DocsFrame>
{/if}
