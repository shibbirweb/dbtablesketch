<script lang="ts">
  // A sticky note on the canvas (SN-01 to SN-04), the design preview's, shared by both canvases.
  // Drag it to move (the canvas's gesture); double-click or Enter to write in it, saved as one
  // undo step when the field loses focus; Escape saves and closes the field. When selected it shows resize handles on its edges and corners (SN-04) and a toggle by its
  // corner that opens a toolbar with its color (SN-02), text size (SN-03) and Delete. The toolbar
  // and handles keep their screen size at any zoom, and sit beside the note (not inside it),
  // since the note itself is a button. `box` places them: the preview passes the note's diagram
  // position, the real canvas 0, 0 inside the note's node.
  import PaletteIcon from "@lucide/svelte/icons/palette";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import { tick } from "svelte";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { messages } from "#lib/i18n/en.ts";

  import type { ChangeMark } from "./change-marks.ts";
  import NoteView from "./note-view.svelte";
  import {
    noteColorNames,
    noteFontSizes,
    type NoteBounds,
    type NoteColorName,
    type NoteFontSize,
    type NoteResizeHandle,
  } from "./note-styles.ts";

  type Props = {
    id: string;
    text: string;
    colorName: NoteColorName;
    fontSize: NoteFontSize;
    box: NoteBounds;
    isSelected: boolean;
    /** What compare mode says of the note (VH-05.2). */
    change?: ChangeMark;
    startEditing: boolean;
    /** The canvas zoom, so the toolbar and handles stay the same size on screen. */
    zoom: number;
    /** Whether the note can be changed here (a read-only diagram has no handles or toolbar). */
    isEditable?: boolean;
    /** Whether its text, color and size of letters can be changed, and not only its box. */
    isSchemaEditable?: boolean;
    class?: string;
    style?: string;
    onNodePointerDown: (event: PointerEvent, noteId: string) => void;
    onResizeStart: (event: PointerEvent, noteId: string, handle: NoteResizeHandle) => void;
    onTextChange: (noteId: string, text: string) => void;
    onColorChange: (noteId: string, color: NoteColorName) => void;
    onFontSizeChange: (noteId: string, fontSize: NoteFontSize) => void;
    onDelete: (noteId: string) => void;
    onEditingDone: () => void;
    /** Space selects the note, so its toolbar is a Tab away (TH-04.1, TH-04.2). */
    onSelectWithKeyboard: (noteId: string) => void;
    /** Whether the toolbar is open; a toggle by the note's corner opens and closes it. */
    isToolbarShown: boolean;
    onToggleToolbar: () => void;
  };

  let {
    id,
    text,
    colorName,
    fontSize,
    box,
    isSelected,
    change,
    startEditing,
    zoom,
    isEditable = true,
    isSchemaEditable = isEditable,
    class: extraClass = "",
    style: extraStyle = "",
    onNodePointerDown,
    onResizeStart,
    onTextChange,
    onColorChange,
    onFontSizeChange,
    onDelete,
    onEditingDone,
    onSelectWithKeyboard,
    isToolbarShown,
    onToggleToolbar,
  }: Props = $props();

  let isEditing = $state(false);
  let textField = $state<HTMLTextAreaElement | null>(null);

  const fontSizeNames = Object.keys(noteFontSizes) as NoteFontSize[];
  const fontSizeLabels: Record<NoteFontSize, string> = {
    small: "S",
    medium: "M",
    large: "L",
    extraLarge: "XL",
  };
  /** Each handle sits at a fraction of the note's width and height. */
  const handles: { handle: NoteResizeHandle; offsetX: number; offsetY: number; cursor: string }[] =
    [
      { handle: "n", offsetX: 0.5, offsetY: 0, cursor: "ns-resize" },
      { handle: "s", offsetX: 0.5, offsetY: 1, cursor: "ns-resize" },
      { handle: "e", offsetX: 1, offsetY: 0.5, cursor: "ew-resize" },
      { handle: "w", offsetX: 0, offsetY: 0.5, cursor: "ew-resize" },
      { handle: "ne", offsetX: 1, offsetY: 0, cursor: "nesw-resize" },
      { handle: "nw", offsetX: 0, offsetY: 0, cursor: "nwse-resize" },
      { handle: "se", offsetX: 1, offsetY: 1, cursor: "nwse-resize" },
      { handle: "sw", offsetX: 0, offsetY: 1, cursor: "nesw-resize" },
    ];
  const handleSize = $derived(9 / zoom);

  async function edit() {
    if (!isSchemaEditable) {
      return;
    }
    isEditing = true;
    await tick();
    textField?.focus();
  }

  $effect(() => {
    if (startEditing) {
      void edit();
    }
  });
</script>

{#snippet textEditor()}
  <textarea
    bind:this={textField}
    aria-label={messages.noteText}
    class="nodrag nopan nowheel h-full w-full flex-1 resize-none bg-transparent outline-none"
    value={text}
    onpointerdown={(event) => event.stopPropagation()}
    onkeydown={(event) => {
      event.stopPropagation();
      if (event.key === "Escape") {
        // Leave through blur, which saves the text and closes the field, so Escape keeps what
        // was written as clicking away does (SN-01.1). Removing a focused field does not
        // always fire blur, so closing it here first would lose a new note's text.
        event.currentTarget.blur();
      }
    }}
    onblur={(event) => {
      onTextChange(id, event.currentTarget.value);
      isEditing = false;
      onEditingDone();
    }}></textarea>
{/snippet}

<NoteView
  {id}
  {text}
  color="var(--note-{colorName})"
  fontSize={noteFontSizes[fontSize]}
  {isSelected}
  {change}
  class="focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none {extraClass}"
  style={extraStyle}
  attributes={{
    role: "button",
    tabindex: 0,
    "aria-pressed": isSelected,
    "aria-label": editorMessages.withChange(
      text ? messages.noteLabel(text) : messages.emptyNote,
      change,
    ),
    onpointerdown: (event) => {
      if (!isEditing) {
        onNodePointerDown(event, id);
      }
    },
    ondblclick: edit,
    onkeydown: (event) => {
      if (!isEditing && event.key === "Enter") {
        event.preventDefault();
        void edit();
      } else if (!isEditing && event.key === " ") {
        event.preventDefault();
        onSelectWithKeyboard(id);
      }
    },
  }}
  editor={isEditing ? textEditor : undefined}
/>

{#if isSelected && !isEditing && isEditable}
  {#each handles as resizeHandle (resizeHandle.handle)}
    <!-- Pointer-only resize handles, beside the note. -->
    <span
      aria-hidden="true"
      data-note-resize={resizeHandle.handle}
      class="nodrag nopan absolute z-20 rounded-[2px] border border-blueprint bg-card"
      style="left: {box.x + resizeHandle.offsetX * box.width}px; top: {box.y +
        resizeHandle.offsetY *
          box.height}px; width: {handleSize}px; height: {handleSize}px; transform: translate(-50%, -50%); cursor: {resizeHandle.cursor};"
      onpointerdown={(event) => onResizeStart(event, id, resizeHandle.handle)}
    ></span>
  {/each}
{/if}

{#if isSelected && !isEditing && isSchemaEditable}
  <button
    type="button"
    data-canvas-control
    data-note-controls={id}
    aria-pressed={isToolbarShown}
    aria-label={messages.noteToolbarToggle}
    title={messages.noteToolbarToggle}
    class="nodrag nopan absolute z-20 flex size-7 items-center justify-center rounded-md border bg-popover text-muted-foreground shadow-sm hover:text-foreground aria-pressed:border-blueprint aria-pressed:text-blueprint"
    style="left: {box.x + box.width}px; top: {box.y}px; transform: scale({1 /
      zoom}) translate(-100%, calc(-100% - 6px)); transform-origin: top left;"
    onpointerdown={(event) => event.stopPropagation()}
    ondblclick={(event) => event.stopPropagation()}
    onclick={onToggleToolbar}
  >
    <PaletteIcon aria-hidden="true" class="size-4" />
  </button>

  {#if isToolbarShown}
    <!-- Opens to the left of the toggle (28px wide, at the note's right edge), in the same row,
         so it never covers the toggle that closes it. Its bottom sits 3px above the note: the
         toolbar is 6px taller than the toggle, so the two share a center line. -->
    <div
      data-canvas-control
      data-note-controls={id}
      role="toolbar"
      aria-label={messages.noteTools}
      tabindex="-1"
      class="nodrag nopan absolute z-20 flex items-center gap-1 rounded-lg border bg-popover p-1 text-popover-foreground shadow-md"
      style="left: {box.x + box.width}px; top: {box.y}px; transform: scale({1 /
        zoom}) translate(calc(-100% - 34px), calc(-100% - 3px)); transform-origin: top left; font-size: 12px;"
      onpointerdown={(event) => event.stopPropagation()}
      ondblclick={(event) => event.stopPropagation()}
    >
      <div role="radiogroup" aria-label={messages.noteColor} class="flex items-center gap-0.5">
        {#each noteColorNames as noteColorName (noteColorName)}
          <button
            type="button"
            role="radio"
            aria-checked={colorName === noteColorName}
            aria-label={messages.noteColors[noteColorName]}
            title={messages.noteColors[noteColorName]}
            class="flex size-6 items-center justify-center rounded-md hover:bg-accent aria-checked:ring-2 aria-checked:ring-blueprint"
            onclick={() => onColorChange(id, noteColorName)}
          >
            <span
              aria-hidden="true"
              class="size-4 rounded-full border border-note-border"
              style="background: var(--note-{noteColorName});"
            ></span>
          </button>
        {/each}
      </div>
      <span aria-hidden="true" class="mx-0.5 h-5 w-px bg-border"></span>
      <div
        role="radiogroup"
        aria-label={messages.noteFontSize}
        class="flex rounded-md border bg-background p-0.5"
      >
        {#each fontSizeNames as fontSizeName (fontSizeName)}
          <button
            type="button"
            role="radio"
            aria-checked={fontSize === fontSizeName}
            aria-label={messages.noteFontSizes[fontSizeName]}
            class="min-w-6 rounded px-1 font-mono text-[11px] text-muted-foreground hover:text-foreground aria-checked:bg-blueprint aria-checked:font-semibold aria-checked:text-primary-foreground"
            onclick={() => onFontSizeChange(id, fontSizeName)}
          >
            {fontSizeLabels[fontSizeName]}
          </button>
        {/each}
      </div>
      <span aria-hidden="true" class="mx-0.5 h-5 w-px bg-border"></span>
      <button
        type="button"
        class="flex size-6 items-center justify-center rounded-md text-destructive hover:bg-destructive/10"
        aria-label={messages.deleteNote}
        title={messages.deleteNote}
        onclick={() => onDelete(id)}
      >
        <Trash2Icon aria-hidden="true" class="size-3.5" />
      </button>
    </div>
  {/if}
{/if}
