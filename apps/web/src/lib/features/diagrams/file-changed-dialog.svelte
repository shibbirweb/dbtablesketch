<script lang="ts">
  // Asked before Save writes a linked file that changed on disk since the app last read or wrote
  // it (PG-09.7): Overwrite, Open the file's version or Cancel; never overwritten silently. It
  // renders props, so the design preview and the real editor share it.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    isOpen: boolean;
    fileName: string;
    onOverwrite: () => void;
    onOpenFileVersion: () => void;
    onCancel: () => void;
  };

  let { isOpen, fileName, onOverwrite, onOpenFileVersion, onCancel }: Props = $props();
  const labels = messages.fileChanged;
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onCancel();
    }
  }}
>
  <Dialog.Content data-file-changed-dialog>
    <Dialog.Header>
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.description(fileName)}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={onCancel}>{labels.cancel}</Button>
      <Button variant="outline" onclick={onOpenFileVersion}>{labels.openFileVersion}</Button>
      <!-- The default style: the destructive one is below 4.5:1 contrast in dark mode. -->
      <Button onclick={onOverwrite}>{labels.overwrite}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
