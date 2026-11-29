<script lang="ts">
  // The editor route. Each diagram id gets a fresh editor (and core), also when File > Open
  // moves from one diagram to another without leaving the page.
  import { page } from "$app/state";

  import DiagramEditor from "#lib/features/shell/diagram-editor.svelte";

  const diagramId = $derived(page.params.id ?? "");
</script>

{#key diagramId}
  <DiagramEditor {diagramId} />
{/key}
