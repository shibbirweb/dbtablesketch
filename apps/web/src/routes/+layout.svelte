<script lang="ts">
  import "../app.css";

  import { onMount, type Snippet } from "svelte";

  import { page } from "$app/state";

  import { Toaster } from "@dbtablesketch/ui/components/ui/sonner/index.js";
  import { ModeWatcher } from "@dbtablesketch/ui/theme.js";

  import { prefetchAppCodeWhenIdle } from "#lib/app-prefetch.ts";
  import { isServerMode } from "#lib/app-info.ts";
  import { provideOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import { providePendingImportHandOff } from "#lib/features/diagrams/pending-imports.ts";
  import { sourceLink } from "#lib/features/source-code/source-link.svelte.ts";
  import { createDiagramPlace } from "#lib/storage/diagram-place.ts";
  import {
    createBrowserAppStorage,
    createServerAppStorage,
    provideAppStorage,
    provideDiagramPlace,
  } from "#lib/storage/storage-context.ts";

  let { children }: { children: Snippet } = $props();

  // Static mode keeps diagrams in this browser (D10); server mode on the server (SV-06.9).
  provideAppStorage(isServerMode ? createServerAppStorage() : createBrowserAppStorage());
  provideDiagramPlace(createDiagramPlace(isServerMode ? "server" : "browser"));
  provideOpenedFileHandOff();
  providePendingImportHandOff();
  // An embed (SH-03) loads nothing ahead and asks for no link in somebody else's page.
  const isEmbed = isServerMode && page.route.id?.startsWith("/embed/") === true;
  onMount(() => {
    if (isEmbed) {
      return;
    }
    // Loads the code the app fetches on demand once the first page is idle (PG-10.2).
    prefetchAppCodeWhenIdle();
    // Server mode asks the server for its source link once (SV-09.3); the static build keeps its own.
    if (isServerMode) {
      void sourceLink.askServer();
    }
  });
</script>

<ModeWatcher />
<Toaster position="bottom-center" />
{@render children()}
