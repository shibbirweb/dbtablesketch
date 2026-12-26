<script lang="ts">
  // The preview's command palette (feature 26): its own view actions first, then the menus'
  // commands, its tables and columns, given to the shared palette.
  import type { EditorCommand } from "#lib/commands/command-registry.ts";
  import CommandPalette from "#lib/features/canvas-ui/command-palette.svelte";
  import {
    commandActions,
    type PaletteAction,
    type PaletteColumn,
    type PaletteTable,
  } from "#lib/features/canvas-ui/command-palette-entries.ts";
  import type { DiagramSwitch } from "#lib/features/diagrams/diagram-switch.ts";
  import { messages } from "#lib/i18n/en.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";
  import { searchedNameOf } from "./searched-name.ts";

  type Props = { commands: EditorCommand[]; diagramSwitch: DiagramSwitch };

  let { commands, diagramSwitch }: Props = $props();
  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();
  const labels = messages.commandPalette;

  /** The preview's own actions, then the menus' commands. */
  const actions = $derived<PaletteAction[]>([
    {
      key: "present",
      label: labels.actions.present,
      run: () => editor.startPresenting(),
    },
    {
      key: "focus",
      label: editor.isFocusModeOn ? labels.actions.stopFocus : labels.actions.focus,
      shortcut: "F",
      run: () => (editor.isFocusModeOn = !editor.isFocusModeOn),
    },
    {
      key: "columns-all",
      label: labels.actions.columnsAll,
      run: () => (editor.columnDisplay = "all"),
    },
    {
      key: "columns-keys",
      label: labels.actions.columnsKeys,
      run: () => (editor.columnDisplay = "keys"),
    },
    {
      key: "columns-names",
      label: labels.actions.columnsNames,
      run: () => (editor.columnDisplay = "names"),
    },
    {
      key: "labels-none",
      label: labels.actions.labelsNone,
      run: () => (editor.lineLabels = "none"),
    },
    {
      key: "labels-kind",
      label: labels.actions.labelsKind,
      run: () => (editor.lineLabels = "kind"),
    },
    {
      key: "labels-name",
      label: labels.actions.labelsName,
      run: () => (editor.lineLabels = "name"),
    },
    {
      key: "zoom-selection",
      label: messages.zoomToSelection,
      shortcut: "Shift+2",
      run: () => editor.zoomToSelection(),
    },
    {
      key: "reset-positions",
      label: messages.resetAllPositions,
      run: () => (editor.isResetPositionsDialogOpen = true),
    },
    {
      key: "collapse-all",
      label: messages.collapseAllCanvasTables,
      run: () =>
        diagram.setTablesCollapsed(
          diagram.tables.map((table) => table.id),
          true,
        ),
    },
    {
      key: "expand-all",
      label: messages.expandAllCanvasTables,
      run: () =>
        diagram.setTablesCollapsed(
          diagram.tables.map((table) => table.id),
          false,
        ),
    },
    ...commandActions(commands),
  ]);
  const tables = $derived<PaletteTable[]>(
    diagram.tables.map((table) => ({
      id: table.id,
      name: diagram.shownNameOf(table),
      columnCount: table.columns.length,
    })),
  );

  function findColumns(search: string): PaletteColumn[] {
    return diagram.tables
      .flatMap((table) =>
        table.columns.map((column) => ({
          id: column.id,
          tableId: table.id,
          tableName: diagram.shownNameOf(table),
          searchedName: `${searchedNameOf(diagram, table, search)}.${column.name}`.toLowerCase(),
          name: column.name,
          type: column.type,
        })),
      )
      .filter((column) => column.searchedName.includes(search));
  }
</script>

<CommandPalette
  isOpen={editor.isCommandPaletteOpen}
  onOpenChange={(isOpen) => (editor.isCommandPaletteOpen = isOpen)}
  {actions}
  {tables}
  {findColumns}
  {diagramSwitch}
  onGoToTable={(tableId) => editor.locateTable(tableId)}
  onGoToColumn={(tableId, columnId) => {
    editor.locateTable(tableId);
    editor.editColumn(tableId, columnId);
  }}
/>
