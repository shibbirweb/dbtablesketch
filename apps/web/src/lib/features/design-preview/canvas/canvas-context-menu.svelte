<script lang="ts" module>
  /** What was right-clicked (feature 17), and where, in page and diagram coordinates. */
  export type ContextMenuTarget = {
    kind: "table" | "tables" | "group" | "note" | "relationship" | "canvas";
    id?: string;
    clientX: number;
    clientY: number;
    diagramX: number;
    diagramY: number;
  };
</script>

<script lang="ts">
  // The canvas right-click menu (feature 17): the shared menu view
  // (`canvas-ui/canvas-context-menu-view`) with the preview's actions for what was
  // right-clicked, a table, several tables, a group, a note, a line or empty canvas.
  import { goto } from "$app/navigation";
  import { page } from "$app/state";

  import CanvasContextMenuView, {
    type ContextMenuActions,
    type ContextMenuState,
  } from "#lib/features/canvas-ui/canvas-context-menu-view.svelte";
  import { docsTableAddress } from "#lib/features/docs/docs-addresses.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import {
    addNoteAt,
    addTableAt,
    alignSelection,
    copySelection,
    deleteSelection,
    distributeSelection,
    duplicateSelection,
    groupSelection,
    pasteClipboard,
    selectAllTables,
  } from "../editor-actions.ts";
  import { useEditorPreviewState } from "../editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "../preview-diagram.svelte.ts";
  import {
    groupColorNames,
    type GroupColorName,
    noteColorNames,
    type NoteColorName,
    tableColorNames,
    type TableColorName,
  } from "../sample-schema.ts";

  type Props = {
    target: ContextMenuTarget | null;
    onClose: () => void;
    /** Tidy line works on the selected line's drawn route, which the canvas has. */
    onTidyLine: (relationshipId: string) => void;
    /** Goes to the table's block in the code (CM-07.1). */
    onShowInCode: (tableId: string) => void;
  };

  let { target, onClose, onTidyLine, onShowInCode }: Props = $props();
  const editor = useEditorPreviewState();
  const diagram = usePreviewDiagram();
  const place = useDiagramPlace();

  const table = $derived(
    target?.kind === "table" && target.id ? diagram.table(target.id) : undefined,
  );
  const group = $derived(
    target?.kind === "group"
      ? diagram.groups.find((candidate) => candidate.id === target.id)
      : undefined,
  );
  const note = $derived(
    target?.kind === "note"
      ? diagram.notes.find((candidate) => candidate.id === target.id)
      : undefined,
  );
  const relationship = $derived(
    target?.kind === "relationship"
      ? diagram.relationships.find((candidate) => candidate.id === target.id)
      : undefined,
  );
  const selectedTables = $derived(
    diagram.tables.filter((candidate) => editor.isTableSelected(candidate.id)),
  );
  const areAllSelectedCollapsed = $derived(
    selectedTables.every((candidate) => candidate.isCollapsed),
  );
  const areAllSelectedLocked = $derived(selectedTables.every((candidate) => candidate.isLocked));
  /** A group's tables, for locking the group (feature 31). */
  const groupTables = $derived(
    group ? diagram.tables.filter((candidate) => candidate.groupId === group.id) : [],
  );
  const isGroupLocked = $derived(
    groupTables.length > 0 && groupTables.every((candidate) => candidate.isLocked),
  );

  const tableColors = tableColorNames.map((colorName) => ({
    name: colorName,
    label: messages.tableColors[colorName],
    swatch: `var(--table-${colorName})`,
  }));

  const menuState = $derived.by((): ContextMenuState => {
    if (table) {
      return {
        title: diagram.shownNameOf(table),
        isCollapsed: Boolean(table.isCollapsed),
        isLocked: Boolean(table.isLocked),
        isFocusModeOn: editor.isFocusModeOn,
        colors: tableColors,
        groups: diagram.groups.map((candidateGroup) => ({
          id: candidateGroup.id,
          name: candidateGroup.name,
          swatch: `var(--table-${candidateGroup.color})`,
        })),
      };
    }
    if (target?.kind === "tables") {
      return {
        selectedTableCount: selectedTables.length,
        isCollapsed: areAllSelectedCollapsed,
        isLocked: areAllSelectedLocked,
      };
    }
    if (group) {
      return {
        title: group.name,
        isLocked: isGroupLocked,
        colors: groupColorNames.map((colorName) => ({
          name: colorName,
          label: messages.tableColors[colorName],
          swatch: `var(--table-${colorName})`,
        })),
      };
    }
    if (note) {
      return {
        colors: noteColorNames.map((colorName) => ({
          name: colorName,
          label: messages.noteColors[colorName],
          swatch: `var(--note-${colorName})`,
        })),
      };
    }
    return { canPaste: editor.clipboard !== null };
  });

  const menuActions = $derived.by((): ContextMenuActions => {
    const copy = () => void copySelection(editor, diagram);
    const duplicate = () => duplicateSelection(editor, diagram);
    const remove = () => deleteSelection(editor, diagram);
    const zoomTo = () => editor.zoomToSelection();
    if (table) {
      return {
        rename: () => {
          editor.selectTable(table.id);
          editor.showLeftPanelTab("tables");
          editor.tableToRename = table.id;
        },
        setColor: (colorName) => diagram.setTableColor(table.id, colorName as TableColorName),
        moveToGroup: (groupId) => diagram.setTableGroup(table.id, groupId),
        newGroup: () => groupSelection(editor, diagram),
        toggleCollapsed: () => diagram.setTablesCollapsed([table.id], !table.isCollapsed),
        toggleLocked: () => diagram.setTablesLocked([table.id], !table.isLocked),
        toggleFocus: () => (editor.isFocusModeOn = !editor.isFocusModeOn),
        showInList: () => editor.revealTableInList(table.id),
        showInCode: () => onShowInCode(table.id),
        viewDocs: () => {
          const tableName = { schemaName: diagram.schemaNameOf(table), name: table.name };
          const docsAddress = place.docsPath(page.params.id ?? "");
          // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
          void goto(docsTableAddress(docsAddress, tableName));
        },
        zoomTo,
        copy,
        duplicate,
        delete: remove,
      };
    }
    if (target?.kind === "tables") {
      const tableIds = selectedTables.map((candidate) => candidate.id);
      return {
        groupThem: () => groupSelection(editor, diagram),
        align: (alignment) => alignSelection(editor, diagram, alignment),
        distribute: (axis) => distributeSelection(editor, diagram, axis),
        toggleCollapsed: () => diagram.setTablesCollapsed(tableIds, !areAllSelectedCollapsed),
        toggleLocked: () => diagram.setTablesLocked(tableIds, !areAllSelectedLocked),
        zoomTo,
        copy,
        duplicate,
        delete: remove,
      };
    }
    if (group) {
      return {
        rename: () => (editor.groupToRename = group.id),
        setColor: (colorName) => diagram.setGroupColor(group.id, colorName as GroupColorName),
        zoomTo,
        copy,
        toggleLocked: () =>
          diagram.setTablesLocked(
            groupTables.map((candidate) => candidate.id),
            !isGroupLocked,
          ),
        delete: remove,
      };
    }
    if (note) {
      return {
        setColor: (colorName) => diagram.setNoteColor(note.id, colorName as NoteColorName),
        editNote: () => (editor.noteToEdit = note.id),
        duplicate,
        delete: remove,
      };
    }
    if (relationship) {
      return {
        ...(relationship.route ? { tidyLine: () => onTidyLine(relationship.id) } : {}),
        ...(relationship.route || relationship.bend
          ? { resetLine: () => diagram.resetRelationshipBend(relationship.id) }
          : {}),
        reverseFlow: () => diagram.reverseRelationshipFlow(relationship.id),
        zoomTo,
        delete: remove,
      };
    }
    if (target?.kind === "canvas") {
      const point = target;
      return {
        addTableHere: () => addTableAt(editor, diagram, point.diagramX - 20, point.diagramY - 20),
        addNoteHere: () => addNoteAt(editor, diagram, point.diagramX, point.diagramY),
        paste: () => pasteClipboard(editor, diagram),
        selectAll: () => selectAllTables(editor, diagram),
        fitToView: () => editor.fitToView(),
      };
    }
    return {};
  });
</script>

<CanvasContextMenuView
  kind={target?.kind ?? null}
  clientX={target?.clientX ?? 0}
  clientY={target?.clientY ?? 0}
  state={menuState}
  actions={menuActions}
  schemaPauseReason={diagram.schemaPauseReason}
  {onClose}
/>
