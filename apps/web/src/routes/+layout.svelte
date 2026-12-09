<script lang="ts">
  import "../app.css";

  import { onMount, type Snippet } from "svelte";

  import { Toaster } from "@dbtablesketch/ui/components/ui/sonner/index.js";
  import { ModeWatcher } from "@dbtablesketch/ui/theme.js";

  import { prefetchAppCodeWhenIdle } from "#lib/app-prefetch.ts";
  import { provideOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import { createBrowserAppStorage, provideAppStorage } from "#lib/storage/storage-context.ts";

  let { children }: { children: Snippet } = $props();

  // Static mode keeps diagrams in this browser (D10); server mode provides ServerStorage here.
  provideAppStorage(createBrowserAppStorage());
  provideOpenedFileHandOff();
  // Loads the code the app fetches on demand once the first page is idle (PG-10.2).
  onMount(prefetchAppCodeWhenIdle);
</script>

<ModeWatcher />
<Toaster position="bottom-center" />
{@render children()}
