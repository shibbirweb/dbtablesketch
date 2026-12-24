<script lang="ts">
  // Share in the top bar of a diagram kept in this browser (SH-01.9, PG-07.3), shared by the design
  // preview and the real editor: it opens Snapshot link, which is all that is shared there. The
  // dialog and what makes the link are loaded the first time.
  import ShareIcon from "@lucide/svelte/icons/share-2";

  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { shareMessages } from "#lib/i18n/share-messages.ts";

  import { loadSnapshotDialog, loadSnapshotLinkMaker } from "./load-share-controls.ts";
  import { shareButtonClass } from "./share-button-look.ts";
  import type { SnapshotLinkMaker } from "./snapshot-link-maker.ts";

  type Props = {
    /** The diagram as it is now, with changes that are not saved. */
    readDocument: () => Promise<ArrayBuffer>;
    /** Save to file, offered in place of a link that would be too long (PG-07.2). */
    saveToFile: () => void;
    /** Loads what makes the link; the design preview has its own for a server's playground. */
    loadLinkMaker?: () => Promise<SnapshotLinkMaker>;
  };

  let { readDocument, saveToFile, loadLinkMaker = loadSnapshotLinkMaker }: Props = $props();

  let shareButton = $state<HTMLElement | null>(null);
  let SnapshotDialog = $state.raw<typeof import("./snapshot-dialog.svelte").default | null>(null);
  let linkMaker = $state.raw<SnapshotLinkMaker | null>(null);
  let isDialogOpen = $state(false);

  /** Also for a DBML link that would be too long (CM-11.2). */
  export async function openDialog(): Promise<void> {
    try {
      const [{ default: LoadedDialog }, loadedMaker] = await Promise.all([
        loadSnapshotDialog(),
        loadLinkMaker(),
      ]);
      SnapshotDialog = LoadedDialog;
      linkMaker = loadedMaker;
      isDialogOpen = true;
    } catch {
      toast.error(shareMessages.snapshot.notLoaded, {
        description: shareMessages.snapshot.tryAgain,
      });
    }
  }
</script>

<button
  bind:this={shareButton}
  type="button"
  class={shareButtonClass}
  aria-label={shareMessages.share}
  aria-haspopup="dialog"
  title={shareMessages.share}
  data-share-button
  onclick={() => void openDialog()}
>
  <ShareIcon aria-hidden="true" class="size-3.5" /><span class="hidden xl:inline"
    >{shareMessages.share}</span
  >
</button>
{#if SnapshotDialog !== null && linkMaker !== null}
  <SnapshotDialog
    isOpen={isDialogOpen}
    onClose={() => (isDialogOpen = false)}
    {linkMaker}
    {readDocument}
    {saveToFile}
    opener={shareButton}
  />
{/if}
