<script lang="ts">
  // SPIKE-01 (#305): a relationship line: a right-angle path with rounded corners (Svelte Flow's
  // smooth step path), with the `*` and `1` labels at its ends above the compact level (RL-10).
  import { BaseEdge, getSmoothStepPath, type EdgeProps } from "@xyflow/svelte";

  import type { RelationshipEdgeData } from "./spike-flow-elements.ts";

  let { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data }: EdgeProps & {
    data?: RelationshipEdgeData;
  } = $props();

  const path = $derived(
    getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 10, offset: 20 })[0],
  );
  const sourceLabelX = $derived(sourceX + (sourcePosition === "right" ? 10 : -10));
  const targetLabelX = $derived(targetX + (targetPosition === "right" ? 10 : -10));
</script>

<BaseEdge {path} class="spike-relationship" />
{#if data?.showsLabels}
  <text x={sourceLabelX} y={sourceY - 6} text-anchor="middle" class="spike-relationship-label">*</text>
  <text x={targetLabelX} y={targetY - 6} text-anchor="middle" class="spike-relationship-label">1</text>
{/if}
