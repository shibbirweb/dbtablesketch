<script lang="ts">
  import type { Snippet } from "svelte";

  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import { docsPathname, listDocsPages } from "#lib/docs/docs-pages.ts";
  import DocsSearch from "#lib/docs/docs-search.svelte";
  import { messages } from "#lib/i18n/en.ts";

  let { children }: { children: Snippet } = $props();
  const docsPages = listDocsPages();

  function isCurrentPage(slug: string): boolean {
    return page.url.pathname === resolve(docsPathname(slug));
  }
</script>

<main class="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-6 py-8 md:flex-row">
  <aside class="md:w-56 md:shrink-0">
    <DocsSearch />
    <nav aria-label={messages.docsNavigation} class="mt-4">
      <ul class="flex flex-col gap-1 text-sm">
        {#each docsPages as docsPage (docsPage.slug)}
          <li>
            <a
              class="hover:bg-muted block rounded-md px-3 py-1.5 aria-[current=page]:font-semibold"
              href={resolve(docsPathname(docsPage.slug))}
              aria-current={isCurrentPage(docsPage.slug) ? "page" : undefined}>{docsPage.title}</a
            >
          </li>
        {/each}
      </ul>
    </nav>
  </aside>
  {@render children()}
</main>
