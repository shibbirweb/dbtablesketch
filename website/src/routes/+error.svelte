<script lang="ts">
  // The website's error page. GitHub Pages serves the root 404.html for every missing path, and
  // SvelteKit renders this page there (app deep links are sent to the app first, see app.html).
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { messages } from "#lib/i18n/en.ts";

  const isNotFound = $derived(page.status === 404);
</script>

<svelte:head>
  <title
    >{isNotFound ? messages.pageNotFound : messages.errorTitle(page.status)} | {messages.siteName}</title
  >
</svelte:head>

<main class="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
  <h1 class="text-3xl font-semibold" data-testid="not-found-title">
    {isNotFound ? messages.pageNotFound : messages.errorTitle(page.status)}
  </h1>
  <p class="text-muted-foreground">
    {isNotFound ? messages.pageNotFoundHint : page.error?.message}
  </p>
  <a class="underline underline-offset-4" href={resolve("/")}>{messages.backHome}</a>
</main>
