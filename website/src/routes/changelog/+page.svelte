<script lang="ts">
  // The changelog page, rendered from the repository's CHANGELOG.md (WS-06, wired in early in W9).
  import Changelog from "../../../../CHANGELOG.md";

  import { messages } from "#lib/i18n/en.ts";
</script>

<svelte:head>
  <title>{messages.changelog} | {messages.siteName}</title>
</svelte:head>

<main class="markdown-content mx-auto w-full max-w-3xl flex-1 px-6 py-8">
  <Changelog />
</main>
