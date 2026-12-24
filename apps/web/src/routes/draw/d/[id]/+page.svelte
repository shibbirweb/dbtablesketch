<script lang="ts">
  // The editor on a playground diagram (PG-01.1).
  import { isServerMode } from "#lib/app-info.ts";
  import DiagramEditorPage from "#lib/features/shell/diagram-editor-page.svelte";
</script>

{#if isServerMode}
  <DiagramEditorPage />
{/if}
