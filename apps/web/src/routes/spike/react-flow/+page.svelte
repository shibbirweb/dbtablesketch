<script lang="ts">
  // SPIKE-01 (#305): the React Flow comparison page. Throwaway: the spike branch is never merged.
  import "@xyflow/react/dist/base.css";

  import { onMount } from "svelte";

  import { page } from "$app/state";

  import { mountReactFlowCanvas } from "#lib/features/canvas-spike/react-flow-canvas.ts";

  let container = $state<HTMLDivElement | null>(null);

  onMount(() => mountReactFlowCanvas(container!, Number(page.url.searchParams.get("tables") ?? 500)));
</script>

<svelte:head><title>Canvas spike, React Flow</title></svelte:head>

<div bind:this={container} class="h-screen w-screen bg-canvas"></div>

<style>
  :global(.spike-handle) {
    width: 8px;
    height: 8px;
    border: 0;
    background: var(--blueprint);
    opacity: 0;
  }
  :global(.react-flow__node:hover .spike-handle) {
    opacity: 1;
  }
  :global(.spike-relationship) {
    stroke: var(--blueprint);
    stroke-width: 1.5;
  }
  :global(.spike-relationship-label) {
    fill: var(--blueprint);
    font: 600 11px ui-monospace, monospace;
  }
  :global(.react-flow__node-table-group) {
    pointer-events: none !important;
  }
  :global(.react-flow__node-table-group .spike-group-header) {
    pointer-events: auto;
    cursor: grab;
  }
</style>
