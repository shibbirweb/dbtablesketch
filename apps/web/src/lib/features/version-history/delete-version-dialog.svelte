<script lang="ts">
  // Confirms Delete version (VH-02.3). Open while `version` is set; `onDelete` deletes and closes,
  // or resolves to why the version is still there, which the dialog says.
  // Focus then goes to the list's Tab stop: the next version, or Tag a version (VH-02.4).
  import { untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import type { VersionSummary } from "#lib/storage/version-storage.ts";

  import { focusVersionList } from "./version-list-keys.ts";

  type Props = {
    version: VersionSummary | null;
    onClose: () => void;
    onDelete: (version: VersionSummary) => Promise<string | null>;
  };

  let { version, onClose, onDelete }: Props = $props();
  const labels = editorMessages.versionHistory;

  let isDeleting = $state(false);
  let problem = $state<string | null>(null);

  $effect.pre(() => {
    if (version !== null) {
      untrack(() => (problem = null));
    }
  });

  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen && !isDeleting) {
      onClose();
    }
  }

  async function confirmDelete() {
    if (!version || isDeleting) {
      return;
    }
    isDeleting = true;
    problem = null;
    try {
      problem = await onDelete(version);
    } finally {
      isDeleting = false;
    }
  }

  function returnFocus(event: Event) {
    if (focusVersionList()) {
      event.preventDefault();
    }
  }
</script>

<Dialog.Root bind:open={() => version !== null, changeOpen}>
  <Dialog.Content onCloseAutoFocus={returnFocus}>
    <Dialog.Header>
      <Dialog.Title class="pr-6 wrap-anywhere"
        >{labels.deleteTitle(version?.name ?? "")}</Dialog.Title
      >
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.deleteDescription}
      </Dialog.Description>
    </Dialog.Header>
    {#if problem !== null}
      <p role="alert" class="text-sm wrap-anywhere text-destructive">{problem}</p>
    {/if}
    <Dialog.Footer>
      <Dialog.Close>
        {#snippet child({ props })}
          <Button variant="outline" {...props} disabled={isDeleting}>{labels.cancel}</Button>
        {/snippet}
      </Dialog.Close>
      <Button variant="destructive" disabled={isDeleting} onclick={confirmDelete}>
        {labels.deleteVersion}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
