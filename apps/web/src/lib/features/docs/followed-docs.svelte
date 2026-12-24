<script lang="ts">
  // The docs of a diagram on the server, opened on their own: the owner's (DC-01.4), a public
  // diagram's (DC-06.1) and an embed's (DC-06.3). They show each save without a reload.
  import { onMount, type Snippet } from "svelte";

  import type { SharedDiagramState } from "#lib/features/sharing/shared-diagram.svelte.ts";

  import DocsPage from "./docs-page.svelte";
  import { FollowedDocument, type ReadFollowedDiagram } from "./followed-document.svelte.ts";

  type Props = {
    readDiagram: ReadFollowedDiagram;
    docsAddress: string;
    diagramAddress: string | null;
    inAppDocsAddress?: string;
    /** Shown while there is no document: it opens, is not there, or could not be read. */
    unopened: Snippet<[Exclude<SharedDiagramState, { kind: "shown" }>]>;
  };

  let { readDiagram, docsAddress, diagramAddress, inAppDocsAddress, unopened }: Props = $props();

  const followed = new FollowedDocument((entityTag) => readDiagram(entityTag));
  const opened = $derived(followed.diagram.state);

  onMount(() => {
    followed.open();
    return () => followed.close();
  });
</script>

{#if opened.kind === "shown"}
  <!-- Read before it is shown, so there is nothing to say while the page describes it. -->
  <DocsPage
    readDocument={async () => followed.document!}
    documentVersion={String(followed.documentVersion)}
    {docsAddress}
    {diagramAddress}
    {inAppDocsAddress}
  >
    {#snippet unopened()}{/snippet}
  </DocsPage>
{:else}
  {@render unopened(opened)}
{/if}
