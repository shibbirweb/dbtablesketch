<script lang="ts" module>
  /** The edges and corners a note can be resized from (SN-04). */
  export type NoteResizeHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
</script>

<script lang="ts">
  // A sticky note on the canvas (SN-01). Drag it to move; double-click or Enter to write in it,
  // saved as one undo step when the field loses focus. When selected it shows resize handles on
  // its edges and corners (SN-04) and a toolbar with its color (SN-02), text size (SN-03) and
  // Delete. The toolbar and handles keep their screen size at any zoom, and sit beside the note
  // (not inside it), since the note itself is a button.
  import PaletteIcon from "@lucide/svelte/icons/palette";
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import { tick } from "svelte";

  import {
    noteColorNames,
    noteFontSizes,
    type NoteColorName,
    type NoteFontSize,
    type SampleNote,
  } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    note: SampleNote;
    isSelected: boolean;
    startEditing: boolean;
    /** The canvas zoom, so the toolbar and handles stay the same size on screen. */
    zoom: number;
    onNodePointerDown: (event: PointerEvent, noteId: string) => void;
    onResizeStart: (event: PointerEvent, noteId: string, handle: NoteResizeHandle) => void;
    onTextChange: (noteId: string, text: string) => void;
    onColorChange: (noteId: string, color: NoteColorName) => void;
    onFontSizeChange: (noteId: string, fontSize: NoteFontSize) => void;
    onDelete: (noteId: string) => void;
    onEditingDone: () => void;
    /** Whether the toolbar is open; a toggle by the note's corner opens and closes it. */
    isToolbarShown: boolean;
    onToggleToolbar: () => void;
  };

  let {
    note,
    isSelected,
    startEditing,
    zoom,
    onNodePointerDown,
    onResizeStart,
    onTextChange,
    onColorChange,
    onFontSizeChange,
    onDelete,
    onEditingDone,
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

<div
  role="button"
  tabindex="0"
  data-note-node={note.id}
  aria-pressed={isSelected}
  aria-label={note.text ? messages.noteLabel(note.text) : messages.emptyNote}
  onpointerdown={(event) => {
    if (!isEditing) {
      onNodePointerDown(event, note.id);
    }
  }}
  ondblclick={edit}
  onkeydown={(event) => {
    if (!isEditing && event.key === "Enter") {
      event.preventDefault();
      void edit();
    }
  }}
  class="absolute flex cursor-grab flex-col rounded-md border border-note-border p-3 leading-snug text-note-foreground shadow-sm select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-pressed:ring-2 aria-pressed:ring-blueprint/50"
  style="left: {note.x}px; top: {note.y}px; width: {note.width}px; height: {note.height}px; background: var(--note-{note.color}); font-size: {noteFontSizes[
    note.fontSize
  ]}px;"
>
  <span
    aria-hidden="true"
    class="absolute -top-2 left-1/2 h-3.5 w-14 -translate-x-1/2 rotate-[-2deg] rounded-[2px] bg-blueprint-soft/80"
  ></span>
  {#if isEditing}
    <textarea
      bind:this={textField}
      aria-label={messages.noteText}
      class="h-full w-full flex-1 resize-none bg-transparent outline-none"
      value={note.text}
      onpointerdown={(event) => event.stopPropagation()}
      onkeydown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") {
          isEditing = false;
          onEditingDone();
        }
      }}
      onblur={(event) => {
        onTextChange(note.id, event.currentTarget.value);
        isEditing = false;
        onEditingDone();
      }}></textarea>
  {:else if note.text}
    <p class="overflow-hidden whitespace-pre-wrap">{note.text}</p>
  {:else}
    <p class="italic opacity-70">{messages.emptyNote}</p>
  {/if}
</div>

{#if isSelected && !isEditing}
  {#each handles as resizeHandle (resizeHandle.handle)}
    <!-- Pointer-only resize handles, beside the note. -->
    <span
      aria-hidden="true"
      data-note-resize={resizeHandle.handle}
      class="absolute z-20 rounded-[2px] border border-blueprint bg-card"
      style="left: {note.x + resizeHandle.offsetX * note.width}px; top: {note.y +
        resizeHandle.offsetY *
          note.height}px; width: {handleSize}px; height: {handleSize}px; transform: translate(-50%, -50%); cursor: {resizeHandle.cursor};"
      onpointerdown={(event) => onResizeStart(event, note.id, resizeHandle.handle)}
    ></span>
  {/each}

  <button
    type="button"
    data-canvas-control
    aria-pressed={isToolbarShown}
    aria-label={messages.noteToolbarToggle}
    title={messages.noteToolbarToggle}
    class="absolute z-20 flex size-7 items-center justify-center rounded-md border bg-popover text-muted-foreground shadow-sm hover:text-foreground aria-pressed:border-blueprint aria-pressed:text-blueprint"
    style="left: {note.x + note.width}px; top: {note.y}px; transform: scale({1 /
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
      role="toolbar"
      aria-label={messages.noteTools}
      tabindex="-1"
      class="absolute z-20 flex items-center gap-1 rounded-lg border bg-popover p-1 text-popover-foreground shadow-md"
      style="left: {note.x + note.width}px; top: {note.y}px; transform: scale({1 /
        zoom}) translate(calc(-100% - 34px), calc(-100% - 3px)); transform-origin: top left; font-size: 12px;"
      onpointerdown={(event) => event.stopPropagation()}
      ondblclick={(event) => event.stopPropagation()}
    >
      <div role="radiogroup" aria-label={messages.noteColor} class="flex items-center gap-0.5">
        {#each noteColorNames as colorName (colorName)}
          <button
            type="button"
            role="radio"
            aria-checked={note.color === colorName}
            aria-label={messages.noteColors[colorName]}
            title={messages.noteColors[colorName]}
            class="flex size-6 items-center justify-center rounded-md hover:bg-accent aria-checked:ring-2 aria-checked:ring-blueprint"
            onclick={() => onColorChange(note.id, colorName)}
          >
            <span
              aria-hidden="true"
              class="size-4 rounded-full border border-note-border"
              style="background: var(--note-{colorName});"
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
            aria-checked={note.fontSize === fontSizeName}
            aria-label={messages.noteFontSizes[fontSizeName]}
            class="min-w-6 rounded px-1 font-mono text-[11px] text-muted-foreground hover:text-foreground aria-checked:bg-blueprint aria-checked:font-semibold aria-checked:text-primary-foreground"
            onclick={() => onFontSizeChange(note.id, fontSizeName)}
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
        onclick={() => onDelete(note.id)}
      >
        <Trash2Icon aria-hidden="true" class="size-3.5" />
      </button>
    </div>
  {/if}
{/if}
