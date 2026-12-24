<script lang="ts">
  // A group's region behind its tables (GR-01, GR-09), the shared group region
  // (`canvas-ui/group-region.svelte`, the design preview's): a dashed, tinted box hugging its
  // tables with a header strip holding the group's folder icon, name and table count. Pressing the
  // header selects the group and moves its tables (the canvas's gesture); double-clicking it or F2
  // renames it; a selected group's toggle opens its toolbar. The rest of the region lets the
  // pointer through to the canvas, as in the preview.
  import { ViewportPortal, type Node, type NodeProps } from "@xyflow/svelte";
  import type { Snippet } from "svelte";

  import { useNoteAndGroupActions } from "#lib/commands/note-and-group-actions.ts";
  import { groupColorChoices } from "#lib/features/canvas-ui/group-colors.ts";
  import GroupRegion from "#lib/features/canvas-ui/group-region.svelte";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";

  import { useCanvasState } from "../canvas-state.svelte.ts";
  import type { GroupNodeData } from "../flow-elements.ts";
  import { tableColorName } from "../table-colors.ts";

  let {
    data,
    width,
    height,
    positionAbsoluteX,
    positionAbsoluteY,
  }: NodeProps<Node<GroupNodeData, "group-region">> = $props();

  const actions = useNoteAndGroupActions();
  const canvas = useCanvasState();
  const index = useDiagramIndex();
  const selection = useSelectionState();
  const group = $derived(data.group);
</script>

<!-- The toggle and toolbar in the front layer, above the lines, as the preview draws them; the
     container has the region's box and border, so they sit where they would inside it. -->
{#snippet frontLayer(controls: Snippet)}
  <ViewportPortal target="front">
    <div
      class="pointer-events-none absolute top-0 left-0 z-1500 border-2 border-transparent"
      style="transform: translate({positionAbsoluteX}px, {positionAbsoluteY}px); width: {width ??
        data.width}px; height: {height ?? 0}px;"
    >
      {@render controls()}
    </div>
  </ViewportPortal>
{/snippet}

<GroupRegion
  id={group.id}
  name={group.name}
  color={canvas.colorOf("group", group.id, group.color)}
  change={canvas.changeOf("group", group.id)}
  colorName={tableColorName(group.color)}
  colors={groupColorChoices}
  width={width ?? data.width}
  tableCount={index.tableCountOf(group.id)}
  isSelected={selection.isSelected(group.id)}
  zoom={canvas.zoom}
  startRenaming={canvas.groupToRename === group.id}
  isToolbarShown={canvas.isGroupToolbarShown}
  isEditable={canvas.isSchemaEditable}
  controlsLayer={frontLayer}
  class="relative h-full w-full"
  onHeaderPointerDown={canvas.callbacks.startGroupMove}
  onRename={(groupId, name) => void actions.renameGroup(groupId, name)}
  onRenamingStarted={() => (canvas.groupToRename = null)}
  onToggleToolbar={() => (canvas.isGroupToolbarShown = !canvas.isGroupToolbarShown)}
  onColorChange={(groupId, colorName) => void actions.setGroupColor(groupId, colorName)}
  onDelete={(groupId) => {
    void actions.deleteGroup(groupId);
    selection.clear();
  }}
/>
