<script lang="ts">
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { messages } from "#lib/i18n/en.ts";

  const diagramId = $derived(page.params.id ?? "");
</script>

<svelte:head>
  <title>{messages.editorTitle(diagramId)} | {messages.appName}</title>
</svelte:head>

<main class="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
  <h1 class="text-xl font-semibold" data-testid="editor-title">
    {messages.editorTitle(diagramId)}
  </h1>
  <p class="text-muted-foreground">{messages.editorComingSoon}</p>
  <a class="underline underline-offset-4" href={resolve("/")}>{messages.backToDiagrams}</a>
</main>
