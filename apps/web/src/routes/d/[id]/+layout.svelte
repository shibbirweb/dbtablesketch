<script lang="ts">
  // Above a diagram's editor and its docs, so that the editor stays open behind them (DC-01.3).
  import type { Snippet } from "svelte";

  import EditorHost from "#lib/features/shell/editor-host.svelte";

  let { children }: { children: Snippet } = $props();
</script>

<EditorHost>{@render children()}</EditorHost>
