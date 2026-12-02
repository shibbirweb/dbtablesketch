<script lang="ts">
  // A group's region behind its tables, the shared group region (`canvas-ui/group-region-view`,
  // the design preview's): a dashed, tinted box with a header strip holding the group's folder
  // icon, name and table count. Drawn only until the groups slice makes groups parent nodes
  // (`table-group`, GR-01 to GR-08); the pointer passes through to the canvas.
  import type { Node, NodeProps } from "@xyflow/svelte";

  import GroupRegionView from "#lib/features/canvas-ui/group-region-view.svelte";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";

  import type { GroupNodeData } from "../flow-elements.ts";
  import { tableColorStyle } from "../table-colors.ts";

  let { data }: NodeProps<Node<GroupNodeData, "group-region">> = $props();

  const index = useDiagramIndex();
  const group = $derived(data.group);
  const tableCount = $derived(index.tables.filter((entry) => entry.group_id === group.id).length);
</script>

<GroupRegionView
  id={group.id}
  name={group.name}
  color={tableColorStyle(group.color)}
  {tableCount}
  isSelected={false}
  isInteractive={false}
  class="h-full w-full"
/>
