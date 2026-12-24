<script lang="ts">
  // The tools pages in the design preview, for the owner's look (IM-12.1, TL-01.1, D2 of the
  // links-and-tools plan): the app's own components at addresses of the preview.
  import { resolve } from "$app/paths";

  import AppSqlFormatter from "#lib/features/tools/app-sql-formatter.svelte";
  import type { ToolPageName } from "#lib/features/tools/tool-pages.ts";
  import ToolsPage from "#lib/features/tools/tools-page.svelte";

  import PreviewTextToDiagram from "./preview-text-to-diagram.svelte";

  /** The page to show; the tools list when null. */
  type Props = { pageName: ToolPageName | null };

  let { pageName }: Props = $props();

  const toolsHref = resolve("/design-preview/tools/[[toolName]]", {});
  const hrefOf = (toolName: ToolPageName) =>
    resolve("/design-preview/tools/[[toolName]]", { toolName });
</script>

{#if pageName === null}
  <ToolsPage {hrefOf} diagramsHref={resolve("/")} />
{:else if pageName === "sql-formatter"}
  <AppSqlFormatter {toolsHref} sqlToDiagramHref={hrefOf("sql-to-diagram")} />
{:else}
  {#key pageName}
    <PreviewTextToDiagram {pageName} {toolsHref} />
  {/key}
{/if}
