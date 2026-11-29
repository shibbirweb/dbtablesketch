<script lang="ts">
  // The landing page placeholder (W9). Its sections and animations come with WS-02 in Phase 1.
  import { resolve } from "$app/paths";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import { appUrl } from "#lib/site-info.ts";
</script>

<svelte:head>
  <title>{messages.siteName}: {messages.tagline}</title>
  <meta name="description" content={messages.summary} />
</svelte:head>

<main
  class="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center"
>
  <h1 class="text-4xl font-semibold tracking-tight sm:text-5xl">{messages.tagline}</h1>
  <p class="text-muted-foreground text-lg">{messages.summary}</p>
  <div class="flex flex-wrap justify-center gap-3">
    <Button href={appUrl()} data-sveltekit-reload>{messages.openApp}</Button>
    <Button href={resolve("docs/")} variant="outline">{messages.readDocs}</Button>
  </div>
  <p class="text-muted-foreground text-sm" data-testid="landing-coming-soon">
    {messages.comingSoon}
  </p>
</main>
