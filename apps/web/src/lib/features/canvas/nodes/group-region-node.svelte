<script lang="ts">
  // A group's region behind its tables: a tinted box with the group's name. Drawn only, until
  // the groups slice makes groups parent nodes (`table-group`, GR-01 to GR-08).
  import type { NodeProps } from "@xyflow/svelte";
  import type { Node } from "@xyflow/svelte";

  import type { GroupNodeData } from "../flow-elements.ts";
  import { tableColorStyle } from "../table-colors.ts";

  let { data }: NodeProps<Node<GroupNodeData, "group-region">> = $props();

  const group = $derived(data.group);
</script>

<div
  class="h-full w-full rounded-xl border border-dashed border-(--group-color)/50 bg-[color-mix(in_oklab,var(--group-color)_6%,transparent)]"
  style="--group-color: {tableColorStyle(group.color)};"
>
  <div class="truncate px-3 py-1.5 text-xs font-semibold tracking-wide text-foreground uppercase">
    {group.name}
  </div>
</div>
