<script lang="ts">
  // The docs embed in the design preview (DC-06.3).
  import { loadPreviewSharedView } from "#lib/features/sharing/load-preview-shared-view.ts";
</script>

{#if loadPreviewSharedView !== undefined}
  {#await loadPreviewSharedView() then { default: PreviewSharedView }}
    <PreviewSharedView view="embed-docs" />
  {/await}
{/if}
