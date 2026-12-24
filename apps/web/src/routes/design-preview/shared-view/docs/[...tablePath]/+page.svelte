<script lang="ts">
  // The docs of a public diagram in the design preview (DC-06.1).
  import { loadPreviewSharedView } from "#lib/features/sharing/load-preview-shared-view.ts";
</script>

{#if loadPreviewSharedView !== undefined}
  {#await loadPreviewSharedView() then { default: PreviewSharedView }}
    <PreviewSharedView view="docs" />
  {/await}
{/if}
