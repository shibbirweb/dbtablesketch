<script lang="ts">
  // A tagged version of a playground diagram (VH-01.4, VH-03).
  import { isServerMode } from "#lib/app-info.ts";
  import DiagramVersionPage from "#lib/features/version-history/diagram-version-page.svelte";
</script>

{#if isServerMode}
  <DiagramVersionPage />
{/if}
