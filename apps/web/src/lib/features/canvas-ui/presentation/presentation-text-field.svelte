<script lang="ts">
  // The Text tool's text box (CV-20.5), drawn in the diagram layer so it pans and zooms: Enter
  // saves, Shift+Enter adds a line, Escape cancels, leaving the box saves. Keys never reach the
  // editor's shortcuts.
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { drawingColorTokens, type TextDraft } from "./presentation-drawing.svelte.ts";

  type Props = {
    draft: TextDraft;
    /** The canvas zoom, so the dashed border stays one pixel wide on screen. */
    zoom: number;
    onInput: (text: string) => void;
    onSave: () => void;
    onCancel: () => void;
    field?: HTMLTextAreaElement | null;
  };

  let { draft, zoom, onInput, onSave, onCancel, field = $bindable(null) }: Props = $props();
</script>

<textarea
  bind:this={field}
  data-text-draft
  aria-label={editorMessages.presentation.textField}
  rows={Math.max(1, draft.text.split("\n").length)}
  class="nopan nodrag nowheel absolute z-50 resize-none overflow-hidden rounded-[2px] border-dashed border-blueprint bg-transparent p-0 font-sans leading-[1.25] font-semibold outline-none [field-sizing:content]"
  style="left: {draft.point.x}px; top: {draft.point
    .y}px; font-size: {draft.size}px; min-width: {draft.size * 4}px; border-width: {1 /
    zoom}px; color: {drawingColorTokens[draft.color]};"
  value={draft.text}
  oninput={(event) => onInput(event.currentTarget.value)}
  onkeydown={(event) => {
    // Typing never reaches the presentation shortcuts.
    event.stopPropagation();
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onSave();
    } else if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
    }
  }}
  onblur={() => onSave()}></textarea>
