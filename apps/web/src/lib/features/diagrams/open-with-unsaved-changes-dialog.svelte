<script lang="ts">
  // Asks where to open another diagram while this one has unsaved changes (PG-09.10): in a new
  // window, or in this window after saving or discarding the changes; Cancel stays. It renders
  // props, so the design preview and the real editor share it.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    isOpen: boolean;
    diagramName: string;
    canSave: boolean;
    onCancel: () => void;
    onOpenInNewWindow: () => void;
    onDiscardAndOpen: () => void;
    onSaveAndOpen: () => void;
  };

  let {
    isOpen,
    diagramName,
    canSave,
    onCancel,
    onOpenInNewWindow,
    onDiscardAndOpen,
    onSaveAndOpen,
  }: Props = $props();
  const labels = messages.openChoice;
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onCancel();
    }
  }}
>
  <Dialog.Content data-open-choice-dialog>
    <Dialog.Header>
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.description(diagramName)}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={onCancel}>{labels.cancel}</Button>
      <Button variant="outline" onclick={onDiscardAndOpen}>{labels.discard}</Button>
      <Button variant="secondary" onclick={onOpenInNewWindow}>{labels.newWindow}</Button>
      <Button disabled={!canSave} onclick={onSaveAndOpen}>{labels.saveAndOpen}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
