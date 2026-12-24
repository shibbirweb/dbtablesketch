<script lang="ts">
  // Manage access (SH-02.2 to SH-02.4): Private or Public, sent as soon as it is chosen, and the
  // link of a public diagram with Copy and New link.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { shareMessages } from "#lib/i18n/share-messages.ts";
  import type { DiagramVisibility } from "#lib/storage/server-storage.ts";

  import type { DiagramAccess } from "./diagram-access.svelte.ts";
  import NewLinkDialog from "./new-link-dialog.svelte";
  import { copyShareLink, shareLinkOf } from "./share-link.ts";
  import VisibilityChoice from "./visibility-choice.svelte";

  let { access }: { access: DiagramAccess } = $props();

  const dialogId = $props.id();
  const linkFieldId = `${dialogId}-link`;
  let linkField = $state<HTMLInputElement | null>(null);
  let newLinkButton = $state<HTMLElement | null>(null);
  let isNewLinkAsked = $state(false);

  const shareLink = $derived(access.shareId === null ? null : shareLinkOf(access.shareId));

  async function choose(visibility: DiagramVisibility) {
    const problem = await access.choose(visibility);
    if (problem !== null) {
      toast.error(shareMessages.notChanged, { description: problem.message });
    }
  }

  async function copyLink() {
    if (shareLink !== null && !(await copyShareLink(shareLink))) {
      linkField?.focus();
      linkField?.select();
    }
  }

  /** The badge that opened the dialog is gone once the diagram is private; Share is always there. */
  function returnFocus(event: Event) {
    const opener = access.dialogOpener?.isConnected
      ? access.dialogOpener
      : document.querySelector<HTMLElement>("[data-share-button]");
    if (opener !== null) {
      event.preventDefault();
      opener.focus();
    }
  }
</script>

<Dialog.Root bind:open={access.isDialogOpen}>
  <Dialog.Content class="max-h-[90vh] overflow-y-auto sm:max-w-md" onCloseAutoFocus={returnFocus}>
    <Dialog.Header>
      <Dialog.Title>{shareMessages.manageAccess}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        {shareMessages.dialogText}
      </Dialog.Description>
    </Dialog.Header>
    <VisibilityChoice
      label={shareMessages.generalAccess}
      visibility={access.visibility ?? "private"}
      onChoose={(visibility) => void choose(visibility)}
    />
    {#if shareLink !== null}
      <div class="grid gap-1.5">
        <label for={linkFieldId} class="text-sm font-medium">{shareMessages.link}</label>
        <div class="flex gap-2">
          <input
            bind:this={linkField}
            id={linkFieldId}
            type="text"
            readonly
            value={shareLink}
            aria-describedby="{linkFieldId}-hint"
            class="h-8 min-w-0 flex-1 rounded-md border bg-background px-3 font-mono text-xs focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
            onfocus={(event) => event.currentTarget.select()}
          />
          <Button onclick={() => void copyLink()}>{shareMessages.copy}</Button>
        </div>
        <p id="{linkFieldId}-hint" class="text-xs text-muted-foreground">
          {shareMessages.linkHint}
        </p>
        <Button
          bind:ref={newLinkButton}
          variant="outline"
          size="sm"
          class="justify-self-start"
          disabled={access.isChanging}
          onclick={() => (isNewLinkAsked = true)}
        >
          {shareMessages.newLink}
        </Button>
      </div>
    {/if}
  </Dialog.Content>
</Dialog.Root>

<NewLinkDialog
  {access}
  isOpen={isNewLinkAsked}
  onClose={() => (isNewLinkAsked = false)}
  opener={newLinkButton}
/>
