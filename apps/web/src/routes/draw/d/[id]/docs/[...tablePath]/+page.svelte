<script lang="ts">
  // The docs of a playground diagram (DC-01, DC-02, PG-01.1).
  import { isServerMode } from "#lib/app-info.ts";
  import DiagramDocsPage from "#lib/features/docs/diagram-docs-page.svelte";
</script>

{#if isServerMode}
  <DiagramDocsPage />
{/if}
