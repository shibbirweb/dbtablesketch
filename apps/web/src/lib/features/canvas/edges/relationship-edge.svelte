<script lang="ts">
  // A relationship line (11-ui-architecture.md, Nodes and edges): a right-angle path with
  // rounded corners, with `*` at the many end and `1` at the one end above the compact level.
  // Drawn only in this slice; the relationships slice adds the notation setting, selection and
  // the popup (RL-03, RL-10).
  import { BaseEdge, getSmoothStepPath, type EdgeProps } from "@xyflow/svelte";

  import type { RelationshipEdge } from "../flow-elements.ts";

  let {
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    data,
  }: EdgeProps<RelationshipEdge> = $props();

  const path = $derived(
    getSmoothStepPath({
      sourceX,
      sourceY,
      targetX,
      targetY,
      sourcePosition,
      targetPosition,
      borderRadius: 10,
      offset: 20,
    })[0],
  );
  const isOneToOne = $derived(data?.relationship.relationship_kind === "one_to_one");
  const sourceLabelX = $derived(sourceX + (sourcePosition === "right" ? 10 : -10));
  const targetLabelX = $derived(targetX + (targetPosition === "right" ? 10 : -10));
</script>

<BaseEdge {path} class="relationship-line" />
{#if data?.showsLabels}
  <text x={sourceLabelX} y={sourceY - 6} text-anchor="middle" class="relationship-label">
    {isOneToOne ? "1" : "*"}
  </text>
  <text x={targetLabelX} y={targetY - 6} text-anchor="middle" class="relationship-label">1</text>
{/if}
