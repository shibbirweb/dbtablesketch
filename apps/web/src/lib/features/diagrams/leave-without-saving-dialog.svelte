<script lang="ts">
  // Asks before leaving a diagram with unsaved changes for another page of the app (PG-08.4).
  // Closing or reloading the tab gets the browser's own question instead.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    isOpen: boolean;
    diagramName: string;
    canSave: boolean;
    onStay: () => void;
    onLeave: () => void;
    onSaveAndLeave: () => void;
  };

  let { isOpen, diagramName, canSave, onStay, onLeave, onSaveAndLeave }: Props = $props();
  const labels = messages.leaveDialog;
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onStay();
    }
  }}
>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.description(diagramName)}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={onStay}>{labels.stay}</Button>
      <Button variant="destructive" onclick={onLeave}>{labels.leave}</Button>
      {#if canSave}
        <Button onclick={onSaveAndLeave}>{labels.saveAndLeave}</Button>
      {/if}
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
