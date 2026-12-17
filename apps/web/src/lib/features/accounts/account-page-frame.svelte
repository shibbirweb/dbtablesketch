<script lang="ts">
  // The frame of the setup, sign-in and sign-up pages: the app's mark and name, then one narrow card with
  // the page's heading, description and form, readable at 320 px wide, and a footer with the source
  // link, so a visitor who has not signed in can reach the server's source (SV-09.2).
  import type { Snippet } from "svelte";

  import AppLogo from "#lib/components/app-logo.svelte";
  import SourceCodeFooter from "#lib/features/source-code/source-code-footer.svelte";
  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    title: string;
    description: string;
    children: Snippet;
  };

  let { title, description, children }: Props = $props();
</script>

<svelte:head>
  <title>{title} | {messages.appName}</title>
</svelte:head>

<div class="flex min-h-dvh flex-col items-center px-4 py-10 sm:py-16">
  <!-- A header, so the app's name sits in a landmark (the banner) as axe asks. -->
  <header class="mb-6 flex items-center gap-2">
    <AppLogo />
    <span class="font-semibold tracking-tight">{messages.appName}</span>
  </header>
  <main class="w-full max-w-sm rounded-lg border bg-card p-5 shadow-xs sm:p-6">
    <h1 class="text-xl font-semibold tracking-tight">{title}</h1>
    <p class="mt-1 text-sm text-muted-foreground">{description}</p>
    <div class="mt-6">
      {@render children()}
    </div>
  </main>
  <SourceCodeFooter class="mt-6" />
</div>
