<script lang="ts">
  import "../app.css";

  import type { Snippet } from "svelte";

  import { resolve } from "$app/paths";

  import { ThemeToggle } from "@dbtablesketch/ui/components/theme/index.js";
  import { ModeWatcher } from "@dbtablesketch/ui/theme.js";

  import { messages } from "#lib/i18n/en.ts";
  import { appUrl, sourceCodeUrl } from "#lib/site-info.ts";

  let { children }: { children: Snippet } = $props();
</script>

<ModeWatcher />

<div class="flex min-h-screen flex-col">
  <header class="border-b">
    <div class="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-3">
      <a class="text-lg font-semibold" href={resolve("/")}>{messages.siteName}</a>
      <nav aria-label={messages.mainNavigation} class="flex items-center gap-4 text-sm">
        <a class="hover:underline" href={resolve("docs/")}>{messages.docs}</a>
        <a class="hover:underline" href={resolve("changelog/")}>{messages.changelog}</a>
        <!-- The app is a separate build at <base>/app/, outside this site's router. -->
        <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
        <a class="hover:underline" href={appUrl()} data-sveltekit-reload>{messages.openApp}</a>
        <a class="hover:underline" href={sourceCodeUrl} rel="external noopener"
          >{messages.sourceCode}</a
        >
        <ThemeToggle label={messages.toggleTheme} />
      </nav>
    </div>
  </header>

  <div class="flex flex-1 flex-col">
    {@render children()}
  </div>

  <footer class="text-muted-foreground border-t">
    <div class="mx-auto w-full max-w-6xl px-6 py-4 text-sm">{messages.license}</div>
  </footer>
</div>
