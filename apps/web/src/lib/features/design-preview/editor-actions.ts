// Editor actions shared by the canvas toolbar, the menu bar and the keyboard shortcuts, so each
// one behaves the same wherever it starts. The CommandRegistry replaces this in Phase 1
// (11-ui-architecture.md, Commands, menus and shortcuts).
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { messages } from "#lib/i18n/en.ts";

import type { EditorPreviewState } from "./editor-preview-state.svelte.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";

/** Adds a table at a diagram point, selects it and opens its name for typing (TB-01, TB-02). */
export function addTableAt(
  editor: EditorPreviewState,
  diagram: PreviewDiagram,
  x: number,
  y: number,
) {
  const tableId = diagram.addTable(editor.snap(x), editor.snap(y));
  editor.selectTable(tableId);
  editor.tableToRename = tableId;
  editor.showLeftPanelTab("tables");
}

export function addTableAtViewCenter(editor: EditorPreviewState, diagram: PreviewDiagram) {
  addTableAt(editor, diagram, editor.viewCenter.x - 120, editor.viewCenter.y - 60);
}

export function addNoteAtViewCenter(editor: EditorPreviewState, diagram: PreviewDiagram) {
  const noteId = diagram.addNote(
    editor.snap(editor.viewCenter.x - 100),
    editor.snap(editor.viewCenter.y - 60),
  );
  editor.select({ kind: "note", id: noteId });
  editor.noteToEdit = noteId;
}

/** Puts the selected table in a new group (GR-07). */
export function groupSelection(editor: EditorPreviewState, diagram: PreviewDiagram) {
  const tableId = editor.selectedTableId;
  if (!tableId) {
    toast(messages.selectTableToGroup);
    return;
  }
  const groupId = diagram.addGroup([tableId]);
  editor.select({ kind: "group", id: groupId });
}

export function deleteSelection(editor: EditorPreviewState, diagram: PreviewDiagram) {
  const selection = editor.selection;
  if (!selection) {
    return;
  }
  if (selection.kind === "table") {
    diagram.deleteTable(selection.id);
  } else if (selection.kind === "note") {
    diagram.deleteNote(selection.id);
  } else if (selection.kind === "group") {
    diagram.deleteGroup(selection.id);
  } else {
    diagram.deleteRelationship(selection.id);
    editor.closeRelationship();
    return;
  }
  editor.select(null);
}

/** Ctrl/Cmd+Enter (CO-01): a column at the bottom of the selected table, ready to type. */
export function addColumnToSelectedTable(editor: EditorPreviewState, diagram: PreviewDiagram) {
  const tableId = editor.selectedTableId;
  if (!tableId) {
    toast(messages.selectTableFirst);
    return;
  }
  const columnId = diagram.addColumn(tableId);
  if (columnId) {
    editor.editColumn(tableId, columnId);
  }
}

/** Ctrl/Cmd+' (IX-04): an index on the selected table, starting with its first plain column. */
export function addIndexToSelectedTable(editor: EditorPreviewState, diagram: PreviewDiagram) {
  const table = editor.selectedTableId ? diagram.table(editor.selectedTableId) : undefined;
  if (!table) {
    toast(messages.selectTableFirst);
    return;
  }
  const firstColumn =
    table.columns.find((column) => column.keyType !== "primary") ?? table.columns[0];
  diagram.addIndex(table.id, firstColumn ? [firstColumn.id] : []);
  editor.showLeftPanelTab("tables");
}
