<script lang="ts">
  // The tools pages in the design preview (IM-12.1), at an address of their own.
  import { loadPreviewTools } from "#lib/features/tools/load-preview-tools.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
</script>

{#if loadPreviewTools !== undefined}
  {#await loadPreviewTools() then { default: PreviewTools }}
    <PreviewTools pageName={data.pageName} />
  {/await}
{/if}
