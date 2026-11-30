<script lang="ts">
  // SPIKE-01 (#305): the Svelte Flow measurement page. Throwaway: the spike branch is never merged.
  import "@xyflow/svelte/dist/base.css";

  import { SvelteFlowProvider } from "@xyflow/svelte";

  import { page } from "$app/state";

  import SpikeFlowView from "#lib/features/canvas-spike/spike-flow-view.svelte";
  import { readSpikeSettings } from "#lib/features/canvas-spike/spike-settings.ts";

  const settings = readSpikeSettings(page.url.searchParams);
</script>

<svelte:head><title>Canvas spike</title></svelte:head>

<div class="h-screen w-screen">
  <SvelteFlowProvider>
    <SpikeFlowView {settings} />
  </SvelteFlowProvider>
</div>
