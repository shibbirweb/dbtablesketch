<script lang="ts">
  // Restore's question (VH-04.1), with "Tag the current diagram first" checked each time it opens.
  // Open while `version` is set; `onRestore` restores and closes, or resolves to why the diagram is
  // as it was, which the dialog says.
  import { untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import type { VersionSummary } from "#lib/storage/version-storage.ts";

  import { focusVersionList } from "./version-list-keys.ts";

  type Props = {
    version: VersionSummary | null;
    /** A version of a newer app cannot be restored (VH-04.4). */
    isFromNewerApp?: boolean;
    onClose: () => void;
    onRestore: (version: VersionSummary, isCurrentTaggedFirst: boolean) => Promise<string | null>;
  };

  let { version, isFromNewerApp = false, onClose, onRestore }: Props = $props();
  const labels = editorMessages.versionHistory;

  let isCurrentTaggedFirst = $state(true);
  let isRestoring = $state(false);
  let problem = $state<string | null>(null);
  const shownProblem = $derived(isFromNewerApp ? labels.newerVersion : problem);

  $effect.pre(() => {
    if (version !== null) {
      untrack(() => {
        isCurrentTaggedFirst = true;
        problem = null;
      });
    }
  });

  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen && !isRestoring) {
      onClose();
    }
  }

  async function confirmRestore() {
    if (!version || isRestoring) {
      return;
    }
    isRestoring = true;
    problem = null;
    try {
      problem = await onRestore(version, isCurrentTaggedFirst);
    } finally {
      isRestoring = false;
    }
  }

  /** A question the save asked is open over this one by now, and keeps the focus. */
  function returnFocus(event: Event) {
    const isQuestionOpen = document.querySelector('[role="dialog"][data-state="open"]') !== null;
    if (isQuestionOpen || focusVersionList()) {
      event.preventDefault();
    }
  }
</script>

<Dialog.Root bind:open={() => version !== null, changeOpen}>
  <!-- In the page, not at its end: portals stack in the order their components were made, and this one
       is made late, so it would cover Save as and the other questions tagging first can ask. -->
  <Dialog.Content onCloseAutoFocus={returnFocus} portalProps={{ disabled: true }}>
    <Dialog.Header>
      <Dialog.Title class="pr-6 wrap-anywhere"
        >{labels.restoreTitle(version?.name ?? "")}</Dialog.Title
      >
      <Dialog.Description class="text-sm text-muted-foreground">
        {labels.restoreDescription}
      </Dialog.Description>
    </Dialog.Header>
    <label class="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        class="size-4 shrink-0 accent-blueprint"
        bind:checked={isCurrentTaggedFirst}
        disabled={isRestoring}
      />
      {labels.tagCurrentFirst}
    </label>
    {#if shownProblem !== null}
      <p role="alert" class="text-sm wrap-anywhere text-destructive">{shownProblem}</p>
    {/if}
    <Dialog.Footer>
      <Dialog.Close>
        {#snippet child({ props })}
          <Button variant="outline" {...props} disabled={isRestoring}>{labels.cancel}</Button>
        {/snippet}
      </Dialog.Close>
      <Button disabled={isRestoring || isFromNewerApp} onclick={confirmRestore}
        >{labels.restore}</Button
      >
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
