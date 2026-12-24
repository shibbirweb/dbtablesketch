<script lang="ts">
  // The playground's diagram list (PG-01.1): the diagrams saved in this browser.
  import { isServerMode } from "#lib/app-info.ts";
  import BrowserDiagramList from "#lib/features/diagrams/browser-diagram-list.svelte";
</script>

{#if isServerMode}
  <BrowserDiagramList />
{/if}
