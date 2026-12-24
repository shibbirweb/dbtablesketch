<script lang="ts">
  // The tools pages in the design preview, for the owner's look (IM-12.1, D2 of the links-and-tools
  // plan): the app's own components, reading the text with the real core. Create diagram only says
  // that the preview makes none.
  import { resolve } from "$app/paths";

  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { appVersion } from "#lib/app-info.ts";
  import { startCoreWorker } from "#lib/core";
  import TextToDiagramPage from "#lib/features/tools/text-to-diagram-page.svelte";
  import type { TextToDiagramPageName } from "#lib/features/tools/tool-pages.ts";
  import ToolsPage from "#lib/features/tools/tools-page.svelte";
  import { toolsMessages } from "#lib/i18n/tools-messages.ts";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";

  /** The page to show; the tools list when null. */
  type Props = { pageName: TextToDiagramPageName | null };

  let { pageName }: Props = $props();

  async function startSession(): Promise<CoreSession> {
    const session = new CoreSession(startCoreWorker());
    await session.start(appVersion);
    return session;
  }

  async function createNothing() {
    toast.info(toolsMessages.previewCreatesNothing);
  }
</script>

{#if pageName === null}
  <ToolsPage
    hrefOf={(toolName) => resolve("/design-preview/tools/[[toolName]]", { toolName })}
    diagramsHref={resolve("/")}
  />
{:else}
  {#key pageName}
    <TextToDiagramPage
      {pageName}
      toolsHref={resolve("/design-preview/tools/[[toolName]]", {})}
      {startSession}
      onCreate={createNothing}
    />
  {/key}
{/if}
