<script lang="ts">
  // The shared view in the design preview (SH-01.5), at an address of its own.
  import { loadPreviewSharedView } from "#lib/features/sharing/load-preview-shared-view.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewSharedView !== undefined}
  {#await loadPreviewSharedView() then { default: PreviewSharedView }}
    {#key data.isShared}
      <PreviewSharedView isShared={data.isShared} />
    {/key}
  {/await}
{/if}
