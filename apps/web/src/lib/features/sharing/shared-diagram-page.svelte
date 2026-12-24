<script lang="ts">
  // What the shared view and the embed have in common: the page's title, and what it says while the
  // diagram is opening, is not shared (SH-03.7) or could not be opened. The diagram itself is the
  // children's.
  import { onMount, type Snippet } from "svelte";

  import { messages } from "#lib/i18n/en.ts";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";

  import type { SharedDiagramSession } from "./shared-diagram-session.svelte.ts";
  import SharedMessagePage from "./shared-message-page.svelte";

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

  const pageTitle = $derived.by(() => {
    if (shown.kind === "shown") {
      return opened.session.diagramName;
    }
    return shown.kind === "not_shared" ? sharingMessages.notSharedPageTitle : sharingMessages.bar;
  });
</script>

<svelte:head>
  <title>{pageTitle} | {messages.appName}</title>
</svelte:head>

{#if shown.kind === "opening"}
  <main class="flex min-h-dvh items-center justify-center p-6">
    <p class="text-muted-foreground" role="status">{messages.editorStates.loading}</p>
  </main>
{:else if shown.kind === "not_shared"}
  <SharedMessagePage title={sharingMessages.notShared} />
{:else if shown.kind === "not_opened"}
  <SharedMessagePage
    title={sharingMessages.notOpenedTitle}
    text={`${shown.reason} ${sharingMessages.triedAgain}`}
  />
{:else}
  {@render children()}
{/if}
