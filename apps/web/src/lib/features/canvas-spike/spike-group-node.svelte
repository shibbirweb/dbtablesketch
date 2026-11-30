<script lang="ts">
  // SPIKE-01 (#305): a group as a Svelte Flow parent node, styled like the design preview's group
  // region (features/canvas/group-region.svelte): a tinted dashed region with a header strip.
  import FolderIcon from "@lucide/svelte/icons/folder";
  import type { NodeProps } from "@xyflow/svelte";

  import { groupHeaderHeight, type GroupNodeData } from "./spike-flow-elements.ts";
  import { tableColorToken } from "./table-color.ts";

  let { data, selected }: NodeProps & { data: GroupNodeData } = $props();
  const group = $derived(data.group);
</script>

<div
  class="rounded-xl border-2 border-dashed"
  style="width: {group.w}px; height: {group.h}px; --group-color: {tableColorToken(group.color)}; border-color: color-mix(in oklab, var(--group-color) {selected
    ? 70
    : 35}%, transparent); background: color-mix(in oklab, var(--group-color) 6%, transparent);"
>
  <div
    class="spike-group-header flex items-center gap-1.5 rounded-t-[10px] px-3 font-mono text-[12px] font-semibold text-foreground"
    style="height: {groupHeaderHeight}px; background: color-mix(in oklab, var(--group-color) 14%, transparent);"
  >
    <FolderIcon aria-hidden="true" class="size-3.5 shrink-0" style="color: var(--group-color);" />
    <span class="truncate">{group.name}</span>
  </div>
</div>
