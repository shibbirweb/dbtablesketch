// Editor actions shared by the canvas toolbar, the menu bar and the keyboard shortcuts, so each
// one behaves the same wherever it starts. The CommandRegistry replaces this in Phase 1
// (11-ui-architecture.md, Commands, menus and shortcuts).
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { messages } from "#lib/i18n/en.ts";

import {
  type Alignment,
  alignedPositions,
  type DistributeAxis,
  distributedPositions,
  type TablePosition,
} from "#lib/features/canvas-ui/arrange-tables.ts";
import { tableHeight } from "./canvas/table-geometry.ts";
import type { EditorPreviewState } from "./editor-preview-state.svelte.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import type { SampleTable } from "./sample-schema.ts";

/** Adds a table at a diagram point, selects it and opens its name for typing (TB-01, TB-02). */
export function addTableAt(
  editor: EditorPreviewState,
  diagram: PreviewDiagram,
  x: number,
  y: number,
) {
  if (diagram.isSchemaPaused()) {
    return;
  }
  const tableId = diagram.addTable(editor.snap(x), editor.snap(y));
  editor.selectTable(tableId);
  editor.tableToRename = tableId;
  editor.showLeftPanelTab("tables");
}

export function addTableAtViewCenter(editor: EditorPreviewState, diagram: PreviewDiagram) {
  addTableAt(editor, diagram, editor.viewCenter.x - 120, editor.viewCenter.y - 60);
}

/** Adds a note at a diagram point and opens it for writing (the canvas right-click menu). */
export function addNoteAt(
  editor: EditorPreviewState,
  diagram: PreviewDiagram,
  x: number,
  y: number,
) {
  if (diagram.isSchemaPaused()) {
    return;
  }
  const noteId = diagram.addNote(editor.snap(x), editor.snap(y));
  editor.select({ kind: "note", id: noteId });
  editor.noteToEdit = noteId;
}

export function addNoteAtViewCenter(editor: EditorPreviewState, diagram: PreviewDiagram) {
  if (diagram.isSchemaPaused()) {
    return;
  }
  const noteId = diagram.addNote(
    editor.snap(editor.viewCenter.x - 100),
    editor.snap(editor.viewCenter.y - 60),
  );
  editor.select({ kind: "note", id: noteId });
  editor.noteToEdit = noteId;
}

/** Puts the selected tables in a new group (GR-01.2, GR-07), moving them out of other groups. */
export function groupSelection(editor: EditorPreviewState, diagram: PreviewDiagram) {
  if (diagram.isSchemaPaused()) {
    return;
  }
  const tableIds = editor.selectedTableIds;
  if (tableIds.length === 0) {
    toast(messages.selectTableToGroup);
    return;
  }
  const groupId = diagram.addGroup(tableIds);
  editor.select({ kind: "group", id: groupId });
}

/** Ctrl/Cmd+A: selects every table on the canvas. */
export function selectAllTables(editor: EditorPreviewState, diagram: PreviewDiagram) {
  editor.selectTables(diagram.tables.map((table) => table.id));
}

export function deleteSelection(editor: EditorPreviewState, diagram: PreviewDiagram) {
  if (diagram.isSchemaPaused()) {
    return;
  }
  if (editor.hasMultipleTablesSelected) {
    diagram.deleteTables(editor.selectedTableIds);
    editor.select(null);
    return;
  }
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
  if (diagram.isSchemaPaused()) {
    return;
  }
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
  if (diagram.isSchemaPaused()) {
    return;
  }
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

/**
 * Arrow keys (feature 19): the selected tables, note or group move one grid step, or four with
 * Shift. Returns whether something moved, so the key does not also scroll the canvas.
 */
export function nudgeSelection(
  editor: EditorPreviewState,
  diagram: PreviewDiagram,
  deltaX: number,
  deltaY: number,
): boolean {
  const selection = editor.selection;
  if (editor.selectedTableIds.length > 0) {
    diagram.nudgeTables(editor.selectedTableIds, deltaX, deltaY);
    return true;
  }
  if (selection?.kind === "note") {
    diagram.nudgeNote(selection.id, deltaX, deltaY);
    return true;
  }
  if (selection?.kind === "group") {
    const groupTableIds = diagram.tables
      .filter((table) => table.groupId === selection.id)
      .map((table) => table.id);
    diagram.nudgeTables(groupTableIds, deltaX, deltaY);
    return groupTableIds.length > 0;
  }
  return false;
}

/** What a copy takes: the selected tables (a group's tables), the lines between them, a note. */
function selectedCopies(editor: EditorPreviewState, diagram: PreviewDiagram) {
  const selection = editor.selection;
  const tableIds =
    selection?.kind === "group"
      ? diagram.tables.filter((table) => table.groupId === selection.id).map((table) => table.id)
      : editor.selectedTableIds;
  const tables = diagram.tables.filter((table) => tableIds.includes(table.id));
  const relationships = diagram.relationships.filter(
    (relationship) =>
      tableIds.includes(relationship.fromTableId) && tableIds.includes(relationship.toTableId),
  );
  const notes =
    selection?.kind === "note" ? diagram.notes.filter((note) => note.id === selection.id) : [];
  if (tables.length === 0 && notes.length === 0) {
    return null;
  }
  // A plain copy, so later edits to the diagram do not change what was copied.
  return JSON.parse(JSON.stringify({ tables, relationships, notes })) as {
    tables: typeof tables;
    relationships: typeof relationships;
    notes: typeof notes;
  };
}

function selectPasted(
  editor: EditorPreviewState,
  pasted: { tableIds: string[]; noteIds: string[] },
) {
  const [noteId] = pasted.noteIds;
  if (pasted.tableIds.length > 0) {
    editor.selectTables(pasted.tableIds);
  } else if (noteId) {
    editor.select({ kind: "note", id: noteId });
  }
}

/** Ctrl/Cmd+C (feature 16). */
export function copySelection(editor: EditorPreviewState, diagram: PreviewDiagram): boolean {
  const copies = selectedCopies(editor, diagram);
  if (!copies) {
    return false;
  }
  editor.clipboard = copies;
  editor.pasteCount = 0;
  toast(messages.clipboard.copied(copies.tables.length + copies.notes.length));
  return true;
}

/** Ctrl/Cmd+X: copies, then deletes what was copied. */
export function cutSelection(editor: EditorPreviewState, diagram: PreviewDiagram) {
  if (diagram.isSchemaPaused()) {
    return;
  }
  if (copySelection(editor, diagram)) {
    deleteSelection(editor, diagram);
  }
}

/** Ctrl/Cmd+V: the copies, a little further each time, selected. */
export function pasteClipboard(editor: EditorPreviewState, diagram: PreviewDiagram) {
  if (diagram.isSchemaPaused()) {
    return;
  }
  const copies = editor.clipboard;
  if (!copies) {
    toast(messages.clipboard.empty);
    return;
  }
  editor.pasteCount += 1;
  const pasted = diagram.pasteCopies(
    copies,
    24 * editor.pasteCount,
    messages.clipboard.pasted(copies.tables.length + copies.notes.length),
  );
  selectPasted(editor, pasted);
}

/** Ctrl/Cmd+D: copies of the selection next to it, without touching what was copied. */
export function duplicateSelection(editor: EditorPreviewState, diagram: PreviewDiagram) {
  if (diagram.isSchemaPaused()) {
    return;
  }
  const copies = selectedCopies(editor, diagram);
  if (!copies) {
    toast(messages.selectTableFirst);
    return;
  }
  const pasted = diagram.pasteCopies(
    copies,
    24,
    messages.clipboard.duplicated(copies.tables.length + copies.notes.length),
  );
  selectPasted(editor, pasted);
}

/** The selected tables as the shared Arrange math reads them (SE-10). */
function arrangeBoxes(editor: EditorPreviewState, tables: SampleTable[]) {
  return tables.map((table) => ({
    id: table.id,
    x: table.x,
    y: table.y,
    w: table.width,
    h: tableHeight(table, editor.areCommentsShown),
  }));
}

function positionsById(positions: TablePosition[]): Record<string, { x: number; y: number }> {
  return Object.fromEntries(positions.map(({ id, x, y }) => [id, { x, y }]));
}

/** Align the selected tables (feature 18), one undo step. */
export function alignSelection(
  editor: EditorPreviewState,
  diagram: PreviewDiagram,
  alignment: Alignment,
) {
  const tables = diagram.tables.filter((table) => editor.isTableSelected(table.id));
  if (tables.length < 2) {
    return;
  }
  diagram.placeTablesAt(
    positionsById(alignedPositions(arrangeBoxes(editor, tables), alignment)),
    messages.arrange.alignedLabel(tables.length),
  );
}

/** Equal gaps between three or more selected tables (feature 18), one undo step. */
export function distributeSelection(
  editor: EditorPreviewState,
  diagram: PreviewDiagram,
  axis: DistributeAxis,
) {
  const tables = diagram.tables.filter((table) => editor.isTableSelected(table.id));
  if (tables.length < 3) {
    return;
  }
  diagram.placeTablesAt(
    positionsById(distributedPositions(arrangeBoxes(editor, tables), axis)),
    messages.arrange.distributedLabel(tables.length),
  );
}
