<script lang="ts">
  // Confirms deleting a saved diagram from the list (PG-08.2). Open while `diagram` is set.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import type { DiagramSummary } from "#lib/storage/storage-adapter.ts";

  type Props = {
    diagram: DiagramSummary | null;
    onClose: () => void;
    onDelete: (diagram: DiagramSummary) => Promise<void>;
  };

  let { diagram, onClose, onDelete }: Props = $props();
  const labels = messages.deleteDialog;

  let isDeleting = $state(false);

  async function confirmDelete() {
    if (!diagram || isDeleting) {
      return;
    }
    isDeleting = true;
    try {
      await onDelete(diagram);
    } finally {
      isDeleting = false;
    }
  }
</script>

<Dialog.Root
  open={diagram !== null}
  onOpenChange={(isOpen) => {
    if (!isOpen) {
      onClose();
    }
  }}
>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{labels.title(diagram?.name ?? "")}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.description}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Dialog.Close>
        {#snippet child({ props })}
          <Button variant="outline" {...props}>{labels.cancel}</Button>
        {/snippet}
      </Dialog.Close>
      <Button variant="destructive" disabled={isDeleting} onclick={confirmDelete}>
        {labels.delete}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
