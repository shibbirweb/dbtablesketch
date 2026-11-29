<script lang="ts">
  import "../app.css";

  import type { Snippet } from "svelte";

  import { Toaster } from "@dbtablesketch/ui/components/ui/sonner/index.js";
  import { ModeWatcher } from "@dbtablesketch/ui/theme.js";

  let { children }: { children: Snippet } = $props();
</script>

<ModeWatcher />
<Toaster position="bottom-center" />
{@render children()}
