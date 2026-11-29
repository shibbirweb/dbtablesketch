<script lang="ts">
  import { messages } from "#lib/i18n/en.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const DocsPage = $derived(data.component);
</script>

<svelte:head>
  <title>{data.pageInfo.title} | {messages.siteName} {messages.docs}</title>
  {#if data.pageInfo.description}
    <meta name="description" content={data.pageInfo.description} />
  {/if}
</svelte:head>

<article class="markdown-content min-w-0 flex-1" data-pagefind-body>
  <DocsPage />
</article>
