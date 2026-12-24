<script lang="ts">
  // Dropping a file anywhere on the page hands it to `onFile`: the diagram list opens it
  // (PG-09.1), an open editor imports it (IM-01.2); with Shift held the list and the editor open it
  // in a new tab (PG-09.10). While a file is dragged over the window, an outline says what
  // dropping does. Text and other drags are left alone.
  import FileUpIcon from "@lucide/svelte/icons/file-up";

  import { messages } from "#lib/i18n/en.ts";
  import { droppedFile, type OpenedFile } from "#lib/storage/file-storage.ts";

  let {
    onFile,
    dropMessage = messages.fileOpening.dropToOpen,
    isIgnored = false,
  }: {
    onFile: (file: OpenedFile | null, options: { isShiftHeld: boolean }) => void;
    /** What the outline says while a file is dragged over the window. */
    dropMessage?: string;
    /** Whether a drop does nothing for now; the browser does not open the file either. */
    isIgnored?: boolean;
  } = $props();

  /** Nested elements fire enter and leave in pairs; the outline shows while the count is above 0. */
  let dragDepth = $state(0);

  function isFileDrag(event: DragEvent): boolean {
    return event.dataTransfer?.types.includes("Files") ?? false;
  }

  function handleDragEnter(event: DragEvent) {
    if (isFileDrag(event)) {
      dragDepth += 1;
    }
  }

  function handleDragOver(event: DragEvent) {
    if (isFileDrag(event)) {
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = isIgnored ? "none" : "copy";
      }
    }
  }

  function handleDragLeave(event: DragEvent) {
    if (isFileDrag(event)) {
      dragDepth = Math.max(0, dragDepth - 1);
    }
  }

  function handleDrop(event: DragEvent) {
    if (!isFileDrag(event) || !event.dataTransfer) {
      return;
    }
    event.preventDefault();
    dragDepth = 0;
    if (isIgnored) {
      return;
    }
    const isShiftHeld = event.shiftKey;
    const reading = droppedFile(event.dataTransfer);
    if (reading) {
      void reading.then((file) => onFile(file, { isShiftHeld }));
    }
  }
</script>

<svelte:window
  ondragenter={handleDragEnter}
  ondragover={handleDragOver}
  ondragleave={handleDragLeave}
  ondrop={handleDrop}
/>

{#if dragDepth > 0 && !isIgnored}
  <div
    class="pointer-events-none fixed inset-2 z-50 flex items-center justify-center rounded-xl border-2 border-dashed border-blueprint bg-background/80 backdrop-blur-sm"
    data-testid="file-drop-target"
  >
    <p class="flex items-center gap-2 font-medium text-blueprint">
      <FileUpIcon aria-hidden="true" class="size-5" />{dropMessage}
    </p>
  </div>
{/if}
