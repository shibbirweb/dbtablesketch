<script lang="ts">
  // What a shared diagram's page says while there is no diagram on it: it is opening, is not shared
  // (SH-03.7) or could not be opened. The shared view, the embed and their docs use it.
  import { messages } from "#lib/i18n/en.ts";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";

  import type { SharedDiagramState } from "./shared-diagram.svelte.ts";
  import SharedMessagePage from "./shared-message-page.svelte";

  let { opened }: { opened: Exclude<SharedDiagramState, { kind: "shown" }> } = $props();

  const pageTitle = $derived(
    opened.kind === "not_shared" ? sharingMessages.notSharedPageTitle : sharingMessages.bar,
  );
</script>

<svelte:head>
  <title>{pageTitle} | {messages.appName}</title>
</svelte:head>

{#if opened.kind === "opening"}
  <main class="flex min-h-dvh items-center justify-center p-6">
    <p class="text-muted-foreground" role="status">{messages.editorStates.loading}</p>
  </main>
{:else if opened.kind === "not_shared"}
  <SharedMessagePage title={sharingMessages.notShared} />
{:else}
  <SharedMessagePage
    title={sharingMessages.notOpenedTitle}
    text={`${opened.reason} ${sharingMessages.triedAgain}`}
  />
{/if}
