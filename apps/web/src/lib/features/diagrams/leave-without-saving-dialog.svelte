<script lang="ts">
  // Asks before leaving a diagram with unsaved changes for another page of the app (PG-08.4),
  // such as the diagram list through File > Close or the top bar logo (PG-08.7): Save saves and
  // leaves, Don't save leaves without saving, and Cancel stays in the editor. Closing or reloading
  // the tab gets the browser's own question instead.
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
    /** Server mode (D2 of the server-saving plan): the words name this server, not the browser. */
    isOnServer?: boolean;
  };

  let {
    isOpen,
    diagramName,
    canSave,
    onStay,
    onLeave,
    onSaveAndLeave,
    isOnServer = false,
  }: Props = $props();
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
        {isOnServer ? labels.descriptionOnServer(diagramName) : labels.description(diagramName)}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={onStay}>{labels.cancel}</Button>
      <Button variant="destructive" onclick={onLeave}>{labels.dontSave}</Button>
      {#if canSave}
        <Button onclick={onSaveAndLeave}>{labels.save}</Button>
      {/if}
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
