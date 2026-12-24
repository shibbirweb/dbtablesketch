<script lang="ts">
  // The shared view (SH-01.5), its versions (VH-06.3) and the embed (SH-03.2) in the design preview, at
  // their own addresses.
  import { loadPreviewSharedView } from "#lib/features/sharing/load-preview-shared-view.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewSharedView !== undefined}
  {#await loadPreviewSharedView() then { default: PreviewSharedView }}
    {#key data.versionId}
      <PreviewSharedView view={data.view} versionId={data.versionId} />
    {/key}
  {/await}
{/if}
