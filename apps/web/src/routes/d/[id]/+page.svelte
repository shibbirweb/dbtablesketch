<script lang="ts">
  // The editor route. Each diagram id gets a fresh editor (and core), also when File > Open
  // moves from one diagram to another without leaving the page. The sample diagram opens the
  // design preview, which has no core and is never saved.
  import { page } from "$app/state";

  import PreviewEditor from "#lib/features/design-preview/preview-editor.svelte";
  import { sampleDiagramName } from "#lib/features/diagrams/sample-diagrams.ts";
  import DiagramEditor from "#lib/features/shell/diagram-editor.svelte";

  const diagramId = $derived(page.params.id ?? "");
  const sampleName = $derived(sampleDiagramName(diagramId));
</script>

{#key diagramId}
  {#if sampleName !== undefined}
    <PreviewEditor {diagramId} diagramName={sampleName} />
  {:else}
    <DiagramEditor {diagramId} />
  {/if}
{/key}
