<script lang="ts">
  // /tools (IM-12.4): the tools pages with a line on each. The design preview shows the same list
  // with links to its own pages.
  import { messages } from "#lib/i18n/en.ts";
  import { toolsMessages } from "#lib/i18n/tools-messages.ts";

  import { textToDiagramPages, type TextToDiagramPageName } from "./tool-pages.ts";
  import ToolsPageFrame from "./tools-page-frame.svelte";

  type Props = {
    /** The resolved address of a page. */
    hrefOf: (pageName: TextToDiagramPageName) => string;
    /** The resolved address of the diagram list. */
    diagramsHref: string;
  };

  let { hrefOf, diagramsHref }: Props = $props();
</script>

<ToolsPageFrame
  title={toolsMessages.title}
  line={toolsMessages.description}
  metaDescription={toolsMessages.metaDescription}
  back={{ href: diagramsHref, label: messages.yourDiagrams }}
>
  <ul class="mt-8 grid gap-4 sm:grid-cols-2" aria-label={toolsMessages.title}>
    {#each textToDiagramPages as { name } (name)}
      <li
        class="relative rounded-lg border bg-card p-4 shadow-xs hover:border-blueprint/60 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
      >
        <!-- eslint-disable svelte/no-navigation-without-resolve -- resolved by the caller -->
        <a
          href={hrefOf(name)}
          class="font-medium after:absolute after:inset-0 focus-visible:outline-none"
          >{toolsMessages.pages[name].title}</a
        >
        <!-- eslint-enable svelte/no-navigation-without-resolve -->
        <p class="mt-1 text-sm text-muted-foreground">{toolsMessages.pages[name].line}</p>
      </li>
    {/each}
  </ul>
</ToolsPageFrame>
