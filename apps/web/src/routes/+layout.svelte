<script lang="ts">
  import "../app.css";

  import { onMount, type Snippet } from "svelte";

  import { Toaster } from "@dbtablesketch/ui/components/ui/sonner/index.js";
  import { ModeWatcher } from "@dbtablesketch/ui/theme.js";

  import { prefetchAppCodeWhenIdle } from "#lib/app-prefetch.ts";
  import { isServerMode, sourceCodeUrl } from "#lib/app-info.ts";
  import { provideOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import { providePendingImportHandOff } from "#lib/features/diagrams/pending-imports.ts";
  import { provideSourceLink, SourceLink } from "#lib/features/source-code/source-link.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { AuthClient } from "#lib/server-api/auth-client.ts";
  import {
    createBrowserAppStorage,
    createServerAppStorage,
    provideAppStorage,
  } from "#lib/storage/storage-context.ts";

  let { children }: { children: Snippet } = $props();

  // Static mode keeps diagrams in this browser (D10); server mode on the server (SV-06.9).
  provideAppStorage(isServerMode ? createServerAppStorage() : createBrowserAppStorage());
  provideOpenedFileHandOff();
  providePendingImportHandOff();
  // Every source link reads this one: the build's own, in server mode the server's (SV-09).
  const sourceLink = provideSourceLink(
    new SourceLink(
      sourceCodeUrl,
      isServerMode ? () => new AuthClient(messages.accountPages).publicInstance() : null,
    ),
  );
  // Loads the code the app fetches on demand once the first page is idle (PG-10.2).
  onMount(prefetchAppCodeWhenIdle);
  onMount(() => void sourceLink.askServer());
</script>

<ModeWatcher />
<Toaster position="bottom-center" />
{@render children()}
