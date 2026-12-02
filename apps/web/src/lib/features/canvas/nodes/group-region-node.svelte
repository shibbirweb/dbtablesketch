<script lang="ts">
  // A group's region behind its tables (GR-01, GR-09), the shared group region
  // (`canvas-ui/group-region.svelte`, the design preview's): a dashed, tinted box hugging its
  // tables with a header strip holding the group's folder icon, name and table count. Pressing the
  // header selects the group and moves its tables (the canvas's gesture); double-clicking it or F2
  // renames it; a selected group's toggle opens its toolbar. The rest of the region lets the
  // pointer through to the canvas, as in the preview.
  import type { Node, NodeProps } from "@xyflow/svelte";

  import { useNoteAndGroupActions } from "#lib/commands/note-and-group-actions.ts";
  import { groupColorChoices } from "#lib/features/canvas-ui/group-colors.ts";
  import GroupRegion from "#lib/features/canvas-ui/group-region.svelte";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";

  import { useCanvasState } from "../canvas-state.svelte.ts";
  import type { GroupNodeData } from "../flow-elements.ts";
  import { tableColorName, tableColorStyle } from "../table-colors.ts";

  let { data, width }: NodeProps<Node<GroupNodeData, "group-region">> = $props();

  const actions = useNoteAndGroupActions();
  const canvas = useCanvasState();
  const index = useDiagramIndex();
  const selection = useSelectionState();
  const group = $derived(data.group);
</script>

<GroupRegion
  id={group.id}
  name={group.name}
  color={tableColorStyle(group.color)}
  colorName={tableColorName(group.color)}
  colors={groupColorChoices}
  width={width ?? data.width}
  tableCount={index.tableCountOf(group.id)}
  isSelected={selection.isSelected(group.id)}
  zoom={canvas.zoom}
  startRenaming={canvas.groupToRename === group.id}
  isToolbarShown={canvas.isGroupToolbarShown}
  isEditable={canvas.isEditable}
  class="h-full w-full"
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
