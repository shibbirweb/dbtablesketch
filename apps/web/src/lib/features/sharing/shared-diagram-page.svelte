<script lang="ts">
  // What the shared view and the embed have in common: the page's title, and what it says while the
  // diagram is opening, is not shared (SH-03.7) or could not be opened. The diagram itself is the
  // children's.
  import { onMount, type Snippet } from "svelte";

  import { messages } from "#lib/i18n/en.ts";

  import type { SharedDiagramSession } from "./shared-diagram-session.svelte.ts";
  import SharedDiagramUnopened from "./shared-diagram-unopened.svelte";

  type Props = {
    /** Opened and closed with this page. */
    opened: SharedDiagramSession;
    children: Snippet;
  };

  let { opened, children }: Props = $props();

  const shown = $derived(opened.diagram.state);

  onMount(() => {
    opened.open();
    return () => opened.close();
  });
</script>

<svelte:head>
  {#if shown.kind === "shown"}
    <title>{opened.session.diagramName} | {messages.appName}</title>
  {/if}
</svelte:head>

{#if shown.kind === "shown"}
  {@render children()}
{:else}
  <SharedDiagramUnopened opened={shown} />
{/if}
