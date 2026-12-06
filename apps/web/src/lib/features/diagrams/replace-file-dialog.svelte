<script lang="ts">
  // Asked when the name chosen in Save as > This device is already in the chosen folder (PG-09.8,
  // D9 of the saving plan): Replace writes this diagram over that file, Cancel goes back to Save
  // as. It renders props, so the design preview and the real editor share it.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    isOpen: boolean;
    fileName: string;
    folderName: string;
    onReplace: () => void;
    onCancel: () => void;
  };

  let { isOpen, fileName, folderName, onReplace, onCancel }: Props = $props();
  const labels = messages.replaceFile;
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onCancel();
    }
  }}
>
  <Dialog.Content data-replace-file-dialog>
    <Dialog.Header>
      <Dialog.Title>{labels.title(fileName)}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.description(folderName)}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={onCancel}>{labels.cancel}</Button>
      <!-- The default style: the destructive one is below 4.5:1 contrast in dark mode. -->
      <Button onclick={onReplace}>{labels.replace}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
