<script lang="ts">
  // The question before a new link (SH-02.4), over Manage access: the old link stops working for
  // everybody who has it. A failure is said here, and the question stays for another try.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { shareMessages } from "#lib/i18n/share-messages.ts";

  import type { DiagramAccess } from "./diagram-access.svelte.ts";

  type Props = {
    access: DiagramAccess;
    isOpen: boolean;
    onClose: () => void;
    /** Gets the focus back. */
    opener: HTMLElement | null;
  };

  let { access, isOpen, onClose, opener }: Props = $props();

  let isMaking = $state(false);
  let problem = $state<string | null>(null);

  function close() {
    problem = null;
    onClose();
  }

  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen && !isMaking) {
      close();
    }
  }

  async function makeNewLink() {
    isMaking = true;
    problem = null;
    const error = await access.makeNewLink();
    isMaking = false;
    if (error === null) {
      close();
      toast.success(shareMessages.newLinkMade);
    } else if (access.visibility !== "public") {
      // Made private elsewhere, so there is no link to replace any more.
      close();
      toast.error(shareMessages.newLinkFailed, { description: error.message });
    } else {
      problem = error.message;
    }
  }

  function returnFocus(event: Event) {
    if (opener?.isConnected) {
      event.preventDefault();
      opener.focus();
    }
  }
</script>

<Dialog.Root bind:open={() => isOpen, changeOpen}>
  <Dialog.Content onCloseAutoFocus={returnFocus}>
    <Dialog.Header>
      <Dialog.Title>{shareMessages.newLinkTitle}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {shareMessages.newLinkText}
      </Dialog.Description>
    </Dialog.Header>
    {#if problem !== null}
      <p role="alert" class="text-sm wrap-anywhere text-destructive">{problem}</p>
    {/if}
    <Dialog.Footer>
      <Dialog.Close>
        {#snippet child({ props })}
          <Button variant="outline" {...props} disabled={isMaking}>{shareMessages.cancel}</Button>
        {/snippet}
      </Dialog.Close>
      <Button disabled={isMaking} onclick={() => void makeNewLink()}>
        {shareMessages.newLink}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
