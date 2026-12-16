<script lang="ts">
  // Asked when a server save answered 409 `revision_conflict` (SV-06.10): the diagram was saved in
  // another tab or browser since this tab opened or last saved it. Reload opens the saved version,
  // dropping this tab's changes; Save as a copy keeps this tab's version as a new diagram. Neither
  // writes the saved diagram. Closing the dialog keeps the question: autosave stays paused and
  // the save status (or Save) opens it again. It renders props, as file-changed-dialog.svelte.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    isOpen: boolean;
    /** True while Reload or Save as a copy runs, so neither is clicked twice. */
    isBusy: boolean;
    onReload: () => void;
    onSaveAsCopy: () => void;
    onClose: () => void;
  };

  let { isOpen, isBusy, onReload, onSaveAsCopy, onClose }: Props = $props();
  const labels = messages.revisionConflict;
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onClose();
    }
  }}
>
  <Dialog.Content data-revision-conflict-dialog>
    <Dialog.Header>
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {messages.storageProblems.conflict}
      </Dialog.Description>
    </Dialog.Header>
    <p class="text-sm text-muted-foreground">{labels.choices}</p>
    <Dialog.Footer>
      <Button variant="outline" disabled={isBusy} onclick={onReload}>{labels.reload}</Button>
      <Button disabled={isBusy} onclick={onSaveAsCopy}>{labels.saveAsCopy}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
