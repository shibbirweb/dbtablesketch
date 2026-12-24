<script lang="ts">
  // A sticky note (SN-01 to SN-04), the shared note (`canvas-ui/sticky-note.svelte`, the design
  // preview's): its text on its color with a strip of tape across the top. Pressing it selects it
  // and Svelte Flow drags it; double-clicking it or Enter opens it for writing, Space selects it; a selected note
  // shows its resize handles and the toggle that opens its toolbar (color, text size, Delete).
  import type { Node, NodeProps } from "@xyflow/svelte";

  import { useNoteAndGroupActions } from "#lib/commands/note-and-group-actions.ts";
  import {
    noteColorNames,
    noteFontSizeFromCore,
    type NoteColorName,
  } from "#lib/features/canvas-ui/note-styles.ts";
  import StickyNote from "#lib/features/canvas-ui/sticky-note.svelte";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";

  import { useCanvasState } from "../canvas-state.svelte.ts";
  import type { NoteNodeData } from "../flow-elements.ts";

  let { data, width, height }: NodeProps<Node<NoteNodeData, "sticky-note">> = $props();

  const actions = useNoteAndGroupActions();
  const canvas = useCanvasState();
  const layout = useLayoutState();
  const selection = useSelectionState();
  const note = $derived(data.note);
  /**
   * A color outside the 8 (from another file) is drawn yellow, the default. Compare mode leaves
   * the notes' own colors out, as the tables' (VH-05.2).
   */
  const colorName = $derived<NoteColorName>(
    canvas.changeMarks
      ? "gray"
      : (noteColorNames as readonly string[]).includes(note.color)
        ? (note.color as NoteColorName)
        : "yellow",
  );
</script>

<StickyNote
  id={note.id}
  text={note.content}
  {colorName}
  change={canvas.changeOf("note", note.id)}
  fontSize={noteFontSizeFromCore[note.font_size]}
  box={{ x: 0, y: 0, width: width ?? note.w, height: height ?? note.h }}
  isSelected={selection.isSelected(note.id)}
  startEditing={canvas.noteToEdit === note.id}
  zoom={canvas.zoom}
  isEditable={canvas.isEditable}
  isSchemaEditable={canvas.isSchemaEditable}
  class="relative h-full w-full"
  isToolbarShown={layout.isNoteToolbarShown}
  onToggleToolbar={() => layout.toggleNoteToolbar()}
  onNodePointerDown={(event, noteId) => {
    if (event.button !== 2) {
      canvas.callbacks.selectNote(noteId);
    }
  }}
  onResizeStart={canvas.callbacks.startNoteResize}
  onTextChange={(noteId, text) => {
    if (text !== note.content) {
      void actions.setNoteText(noteId, text);
    }
  }}
  onColorChange={(noteId, color) => void actions.setNoteColor(noteId, color)}
  onFontSizeChange={(noteId, fontSize) => void actions.setNoteFontSize(noteId, fontSize)}
  onDelete={(noteId) => {
    void actions.deleteNotes([noteId]);
    selection.clear();
  }}
  onEditingDone={() => (canvas.noteToEdit = null)}
  onSelectWithKeyboard={(noteId) => canvas.callbacks.selectNote(noteId)}
/>
