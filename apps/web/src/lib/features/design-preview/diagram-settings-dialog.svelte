<script lang="ts">
  // File > Diagram settings in the design preview (DM-05.1): the shared view on the preview's own
  // diagram. Apply changes every field as one undo step; the preview is never on a server, so
  // autosave is not shown. The defaults only change what the dialog shows for now.
  import type { DiagramSettingsValues } from "#lib/features/canvas-ui/diagram-settings.ts";
  import DiagramSettingsDialogView from "#lib/features/canvas-ui/diagram-settings-dialog-view.svelte";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";
  import { dialectTypes } from "./preview-dialects.ts";

  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();

  const values = $derived<DiagramSettingsValues>({ ...diagram.settings, autosaveSeconds: null });

  function applySettings(chosenValues: DiagramSettingsValues) {
    diagram.applySettings({
      name: chosenValues.name,
      description: chosenValues.description,
      relationshipStyle: chosenValues.relationshipStyle,
      defaultTableColor: chosenValues.defaultTableColor,
      defaultColumnType: chosenValues.defaultColumnType,
      areCommentsCollapsed: chosenValues.areCommentsCollapsed,
    });
    editor.isDiagramSettingsDialogOpen = false;
  }
</script>

<DiagramSettingsDialogView
  isOpen={editor.isDiagramSettingsDialogOpen}
  onOpenChange={(isOpen) => (editor.isDiagramSettingsDialogOpen = isOpen)}
  {values}
  columnTypes={dialectTypes(diagram.dialect)}
  isOnServer={false}
  onApply={applySettings}
/>
