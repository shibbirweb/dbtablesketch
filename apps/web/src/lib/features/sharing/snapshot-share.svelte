<script lang="ts">
  // Share in the top bar of the static build (SH-01.9), shared by the design preview and the real
  // editor: it opens Snapshot link (PG-07.1), which is all the static build shares. The dialog is
  // loaded the first time.
  import ShareIcon from "@lucide/svelte/icons/share-2";

  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { shareMessages } from "#lib/i18n/share-messages.ts";

  import { shareButtonClass } from "./share-button-look.ts";

  type Props = {
    /** The diagram as it is now, with changes that are not saved. */
    readDocument: () => Promise<ArrayBuffer>;
    /** Save to file, offered in place of a link that would be too long (PG-07.2). */
    saveToFile: () => void;
  };

  let { readDocument, saveToFile }: Props = $props();

  let shareButton = $state<HTMLElement | null>(null);
  let SnapshotDialog = $state.raw<typeof import("./snapshot-dialog.svelte").default | null>(null);
  let isDialogOpen = $state(false);

  async function openDialog() {
    try {
      SnapshotDialog ??= (await import("./snapshot-dialog.svelte")).default;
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
{#if SnapshotDialog !== null}
  <SnapshotDialog
    isOpen={isDialogOpen}
    onClose={() => (isDialogOpen = false)}
    {readDocument}
    {saveToFile}
    opener={shareButton}
  />
{/if}
