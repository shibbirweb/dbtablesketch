<script lang="ts">
  // A sticky note on the canvas (SN-01): drag it to move, double-click or Enter to write in it.
  // The text is saved as one undo step when the field loses focus.
  import { tick } from "svelte";

  import type { SampleNote } from "#lib/features/design-preview/sample-schema.ts";
  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    note: SampleNote;
    isSelected: boolean;
    startEditing: boolean;
    onNodePointerDown: (event: PointerEvent, noteId: string) => void;
    onTextChange: (noteId: string, text: string) => void;
    onEditingDone: () => void;
  };

  let { note, isSelected, startEditing, onNodePointerDown, onTextChange, onEditingDone }: Props =
    $props();

  let isEditing = $state(false);
  let textField = $state<HTMLTextAreaElement | null>(null);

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
  class="absolute flex cursor-grab flex-col rounded-md border border-note-border bg-note p-3 text-[13px] leading-snug text-note-foreground shadow-sm select-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-pressed:ring-2 aria-pressed:ring-blueprint/40"
  style="left: {note.x}px; top: {note.y}px; width: {note.width}px; min-height: {note.height}px;"
>
  <span
    aria-hidden="true"
    class="absolute -top-2 left-1/2 h-3.5 w-14 -translate-x-1/2 rotate-[-2deg] rounded-[2px] bg-blueprint-soft/80"
  ></span>
  {#if isEditing}
    <textarea
      bind:this={textField}
      aria-label={messages.noteText}
      class="min-h-24 w-full flex-1 resize-none bg-transparent outline-none"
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
    <p class="whitespace-pre-wrap">{note.text}</p>
  {:else}
    <p class="text-note-foreground/70 italic">{messages.emptyNote}</p>
  {/if}
</div>
