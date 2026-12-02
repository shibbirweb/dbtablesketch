<script lang="ts">
  // A sticky note, the shared note (`canvas-ui/note-view`, the design preview's): its text on its
  // color with a strip of tape across the top. Drawn only, until the notes slice makes notes
  // editable (SN-01 to SN-04).
  import type { Node, NodeProps } from "@xyflow/svelte";

  import NoteView from "#lib/features/canvas-ui/note-view.svelte";

  import type { NoteNodeData } from "../flow-elements.ts";

  let { data }: NodeProps<Node<NoteNodeData, "sticky-note">> = $props();

  const note = $derived(data.note);
  /** The preview's text sizes (SN-03). */
  const fontSizes = { s: 16, m: 18, l: 20, xl: 22 } as const;
</script>

<NoteView
  id={note.id}
  text={note.content}
  color="var(--note-{note.color}, var(--note))"
  fontSize={fontSizes[note.font_size]}
  isSelected={false}
  class="relative h-full w-full"
  attributes={{ "aria-hidden": "true" }}
/>
