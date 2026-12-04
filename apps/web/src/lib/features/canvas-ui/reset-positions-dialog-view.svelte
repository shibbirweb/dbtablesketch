<script lang="ts">
  // Asks before Reset all positions (CV-05.1), on both canvases: Cancel (or Escape) closes it and
  // changes nothing, the main button runs `onConfirm`, which lays the diagram out.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    onConfirm: () => void;
    /** Where the focus goes once the dialog closes; by default back to what had it before. */
    onCloseAutoFocus?: (event: Event) => void;
  };

  let { isOpen, onOpenChange, onConfirm, onCloseAutoFocus }: Props = $props();
</script>

<Dialog.Root open={isOpen} {onOpenChange}>
  <Dialog.Content {onCloseAutoFocus}>
    <Dialog.Header>
      <Dialog.Title>{messages.resetAllPositionsTitle}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {messages.resetAllPositionsDescription}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => onOpenChange(false)}>
        {messages.resetAllPositionsCancel}
      </Button>
      <Button onclick={onConfirm}>{messages.resetAllPositions}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
