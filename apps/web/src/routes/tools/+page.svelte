<script lang="ts">
  // The tools list (IM-12.4), in both builds; on a server it opens without signing in, and the way
  // back leads a signed-out visitor to the playground's diagrams while it is open.
  import { onMount } from "svelte";

  import { resolve } from "$app/paths";

  import { isServerMode } from "#lib/app-info.ts";
  import { readToolVisitor } from "#lib/features/tools/tool-visitor.ts";
  import ToolsPage from "#lib/features/tools/tools-page.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";
  import { PlaygroundClient } from "#lib/server-api/playground-client.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  let diagramsHref = $state(useDiagramPlace().listPath);

  onMount(async () => {
    if (!isServerMode) {
      return;
    }
    const visitor = await readToolVisitor(
      new AuthClient(messages.accountPages),
      new PlaygroundClient(messages.accountPages),
    );
    if (visitor === "playground") {
      diagramsHref = resolve("/draw");
    }
  });
</script>

<ToolsPage hrefOf={(pageName) => resolve(`/tools/${pageName}`)} {diagramsHref} />
