<script lang="ts">
  // Rename a saved diagram from the list (PG-08.2). Open while `diagram` is set.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import type { DiagramSummary } from "#lib/storage/storage-adapter.ts";

  type Props = {
    diagram: DiagramSummary | null;
    onClose: () => void;
    onRename: (diagram: DiagramSummary, diagramName: string) => Promise<void>;
  };

  let { diagram, onClose, onRename }: Props = $props();
  const labels = messages.renameDialog;

  // Starts as the current name each time the dialog opens for a diagram; typing changes it.
  let diagramName = $derived(diagram?.name ?? "");
  let isRenaming = $state(false);
  const canRename = $derived(
    diagramName.trim() !== "" && diagramName.trim() !== diagram?.name && !isRenaming,
  );

  async function rename(event: SubmitEvent) {
    event.preventDefault();
    if (!diagram || !canRename) {
      return;
    }
    isRenaming = true;
    try {
      await onRename(diagram, diagramName);
    } finally {
      isRenaming = false;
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
    <form class="grid gap-4" onsubmit={rename}>
      <Dialog.Header>
        <Dialog.Title>{labels.title}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {labels.description}
        </Dialog.Description>
      </Dialog.Header>
      <label class="grid gap-1.5">
        <span class="text-sm font-medium">{labels.nameLabel}</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          type="text"
          bind:value={diagramName}
          autofocus
          autocomplete="off"
          spellcheck="false"
          maxlength="200"
          class="h-9 w-full rounded-md border bg-background px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
        />
      </label>
      <Dialog.Footer>
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" {...props}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        <Button type="submit" disabled={!canRename}>{labels.rename}</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
