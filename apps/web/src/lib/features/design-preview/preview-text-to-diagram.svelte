<script lang="ts">
  // SQL to diagram and DBML to diagram in the design preview (IM-12.1): the text is read with the
  // real core, and Create diagram only says that the preview makes none.
  import { untrack } from "svelte";

  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { appVersion } from "#lib/app-info.ts";
  import { startCoreWorker } from "#lib/core";
  import { takeHandedOverText } from "#lib/features/tools/handed-over-text.ts";
  import TextToDiagramPage from "#lib/features/tools/text-to-diagram-page.svelte";
  import type { TextToDiagramPageName } from "#lib/features/tools/tool-pages.ts";
  import { toolsMessages } from "#lib/i18n/tools-messages.ts";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";

  type Props = { pageName: TextToDiagramPageName; toolsHref: string };

  let { pageName, toolsHref }: Props = $props();

  const handedOverText = untrack(() => takeHandedOverText(pageName));

  async function startSession(): Promise<CoreSession> {
    const session = new CoreSession(startCoreWorker());
    await session.start(appVersion);
    return session;
  }

  async function createNothing() {
    toast.info(toolsMessages.previewCreatesNothing);
  }
</script>

<TextToDiagramPage
  {pageName}
  {toolsHref}
  {startSession}
  onCreate={createNothing}
  initialText={handedOverText}
/>
