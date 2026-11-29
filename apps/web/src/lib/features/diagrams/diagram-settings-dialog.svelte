<script lang="ts">
  // Diagram settings (11-ui-architecture.md, Dialogs and flows), Phase 1 start: the diagram's
  // name, changed through the core as one undo step. Line notation and defaults join later.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { messages } from "#lib/i18n/en.ts";

  import type { DiagramStorageController } from "./diagram-storage-controller.svelte.ts";

  type Props = {
    controller: DiagramStorageController;
    isOpen: boolean;
    onClose: () => void;
  };

  let { controller, isOpen, onClose }: Props = $props();
  const labels = messages.diagramSettings;

  // Starts from the current name each time the dialog opens; typing changes it.
  let diagramName = $derived(isOpen ? controller.diagramName : "");
  let isApplying = $state(false);
  const canApply = $derived(
    diagramName.trim() !== "" && diagramName.trim() !== controller.diagramName && !isApplying,
  );

  async function apply(event: SubmitEvent) {
    event.preventDefault();
    if (!canApply) {
      return;
    }
    isApplying = true;
    try {
      await controller.rename(diagramName);
      onClose();
    } catch (error) {
      toast.error(labels.renameFailed, { description: (error as Error).message });
    } finally {
      isApplying = false;
    }
  }
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onClose();
    }
  }}
>
  <Dialog.Content>
    <form class="grid gap-4" onsubmit={apply}>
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
        <Button type="submit" disabled={!canApply}>{labels.apply}</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
