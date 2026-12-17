<script lang="ts" generics="Diagram extends { name: string }">
  // Confirms deleting a diagram, from the static list (PG-08.2) or the server dashboard (DM-01.5).
  // Open while `diagram` is set. The description defaults to the static list's text.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    diagram: Diagram | null;
    /** What deleting means here; the static list's "removed from this browser" by default. */
    description?: string;
    onClose: () => void;
    onDelete: (diagram: Diagram) => Promise<void>;
  };

  let {
    diagram,
    description = messages.deleteDialog.description,
    onClose,
    onDelete,
  }: Props = $props();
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
        {description}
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
