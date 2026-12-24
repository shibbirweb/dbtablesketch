<script lang="ts">
  // The editor's page, at /d/<id> and in the playground at /draw/d/<id> (PG-01). Each diagram id gets a fresh editor (and core), also when File > Open
  // moves from one diagram to another without leaving the page. The sample diagram opens the
  // design preview, which has no core and is never saved. A build without the preview
  // (vite.config.ts) has no sample, so there its id is like any unknown diagram id.
  import { page } from "$app/state";

  import { loadPreviewEditor, sampleDiagramName } from "#lib/features/diagrams/sample-diagrams.ts";
  import DiagramEditor from "#lib/features/shell/diagram-editor.svelte";

  const diagramId = $derived(page.params.id ?? "");
  const sampleName = $derived(sampleDiagramName(diagramId));
</script>

{#key diagramId}
  {#if sampleName !== undefined && loadPreviewEditor !== undefined}
    {#await loadPreviewEditor() then previewEditorModule}
      <previewEditorModule.default {diagramId} diagramName={sampleName} />
    {/await}
  {:else}
    <DiagramEditor {diagramId} />
  {/if}
{/key}
