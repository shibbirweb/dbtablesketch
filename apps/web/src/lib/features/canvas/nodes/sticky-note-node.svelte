<script lang="ts">
  // A sticky note: its text on its color. Drawn only, until the notes slice makes notes
  // editable (SN-01 to SN-04).
  import type { Node, NodeProps } from "@xyflow/svelte";

  import type { NoteNodeData } from "../flow-elements.ts";

  let { data }: NodeProps<Node<NoteNodeData, "sticky-note">> = $props();

  const note = $derived(data.note);
  const fontSizes = { s: 16, m: 18, l: 20, xl: 22 } as const;
</script>

<div
  class="h-full w-full overflow-hidden rounded-md border border-(--note-border) p-3 whitespace-pre-wrap text-(--note-foreground) shadow-sm"
  style="background: var(--note-{note.color}, var(--note)); font-size: {fontSizes[
    note.font_size
  ]}px;"
>
  {note.content}
</div>
