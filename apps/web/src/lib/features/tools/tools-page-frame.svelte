<script lang="ts">
  // The frame of /tools and the pages below it (IM-12): the app's bar with a way back, the page's
  // heading and line, and its own title and description for browsers and search engines (IM-12.4).
  // It renders props, so the app and the design preview share it.
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import type { Snippet } from "svelte";

  import { ThemeToggle } from "@dbtablesketch/ui/components/theme/index.js";
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { isServerMode } from "#lib/app-info.ts";
  import AppLogo from "#lib/components/app-logo.svelte";
  import SourceCodeFooter from "#lib/features/source-code/source-code-footer.svelte";
  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    title: string;
    line: string;
    metaDescription: string;
    /** Where the arrow leads, already resolved. */
    back: { href: string; label: string };
    /** Uses more of a wide screen, for two texts side by side. */
    isWide?: boolean;
    children: Snippet;
  };

  let { title, line, metaDescription, back, isWide = false, children }: Props = $props();
</script>

<svelte:head>
  <title>{title} | {messages.appName}</title>
  <meta name="description" content={metaDescription} />
</svelte:head>

<div class="flex min-h-dvh flex-col">
  <header class="flex h-14 items-center gap-3 border-b bg-card px-4 sm:px-6">
    <AppLogo />
    <span class="font-semibold tracking-tight">{messages.appName}</span>
    <div class="ml-auto">
      <ThemeToggle label={messages.toggleTheme} />
    </div>
  </header>

  <main class="relative flex flex-1 flex-col">
    <div
      aria-hidden="true"
      class="blueprint-grid pointer-events-none absolute inset-x-0 top-0 h-72 [mask-image:linear-gradient(to_bottom,black,transparent)]"
    ></div>
    <div
      class="relative mx-auto flex w-full flex-1 flex-col px-4 py-8 sm:px-6 sm:py-10 {isWide
        ? 'max-w-7xl'
        : 'max-w-5xl'}"
    >
      <Button variant="ghost" size="sm" href={back.href} class="-ml-2 self-start">
        <ArrowLeftIcon aria-hidden="true" />{back.label}
      </Button>
      <h1 class="mt-4 text-3xl font-semibold tracking-tight">{title}</h1>
      <p class="mt-2 max-w-2xl text-muted-foreground">{line}</p>
      {@render children()}
    </div>
  </main>

  {#if isServerMode}
    <SourceCodeFooter class="justify-between border-t px-4 py-3 sm:px-6">
      <span>{messages.tagline}</span>
    </SourceCodeFooter>
  {:else}
    <footer class="border-t px-4 py-3 text-sm text-muted-foreground sm:px-6">
      {messages.tagline}
    </footer>
  {/if}
</div>
