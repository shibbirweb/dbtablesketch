<script lang="ts">
  // The linked file next to the diagram name in the top bar (PG-09.8, D9 and D10 of the saving
  // plan): a folder icon and `Projects/orders.dbts.json` for a file saved into a chosen folder, or
  // a file icon and the name alone for a file opened from the computer, whose folder browsers never
  // tell a page. The tooltip says what Save writes, and opens on hover, click, Enter and Space. It renders props, so the design preview and the
  // real editor share it.
  import FileIcon from "@lucide/svelte/icons/file";
  import FolderIcon from "@lucide/svelte/icons/folder";

  import InfoTooltip from "#lib/components/info-tooltip.svelte";
  import { messages } from "#lib/i18n/en.ts";

  import { linkedFilePath, type LinkedFile } from "./save-places.ts";

  let { linkedFile }: { linkedFile: LinkedFile } = $props();
  const labels = messages.linkedFile;

  const path = $derived(linkedFilePath(linkedFile));
  const explanation = $derived(
    linkedFile.folderName === null
      ? labels.fileOnly(linkedFile.fileName)
      : labels.inFolder(linkedFile.fileName, linkedFile.folderName),
  );
</script>

<InfoTooltip text={explanation} contentClass="max-w-72">
  {#snippet trigger({ props })}
    <!-- The trigger's props make it focusable (tabindex 0), so keyboard users reach it, and open
         the explanation on click, Enter and Space (NV-06.1). -->
    <span
      {...props}
      role="note"
      class="flex min-w-0 items-center gap-1 rounded font-mono text-xs text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
      aria-label={labels.label(path)}
      data-testid="linked-file"
      data-folder={linkedFile.folderName === null ? undefined : linkedFile.folderName}
    >
      {#if linkedFile.folderName === null}
        <FileIcon aria-hidden="true" class="size-3.5 shrink-0" data-icon="file" />
      {:else}
        <FolderIcon aria-hidden="true" class="size-3.5 shrink-0" data-icon="folder" />
      {/if}
      <span class="truncate">{path}</span>
    </span>
  {/snippet}
</InfoTooltip>
