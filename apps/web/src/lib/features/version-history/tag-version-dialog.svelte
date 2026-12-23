<script lang="ts">
  // Tag a version (VH-01.1): a name and an optional note. `onTag` tags and closes the dialog; until
  // it settles the dialog stays open and Tag cannot be pressed again. When nothing was tagged it
  // resolves to why, which the dialog says with the name and note still there (VH-01.2).
  import { untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import type { VersionInput } from "#lib/storage/version-storage.ts";

  import { checkVersionInput } from "./version-dialog.ts";
  import { focusVersionList } from "./version-list-keys.ts";

  type Props = {
    isOpen: boolean;
    onClose: () => void;
    onTag: (input: VersionInput) => Promise<string | null>;
  };

  let { isOpen, onClose, onTag }: Props = $props();
  const labels = editorMessages.versionHistory;
  const fieldClass =
    "w-full rounded-md border bg-background px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none aria-invalid:border-destructive";

  let versionName = $state("");
  let versionNote = $state("");
  let isTagging = $state(false);
  /** Why the last Tag did not tag, in words. */
  let problem = $state<string | null>(null);
  /** What had focus before the dialog; the empty list's Tag a version is gone after tagging. */
  let openedFrom: Element | null = null;
  const check = $derived(checkVersionInput({ name: versionName, note: versionNote }));

  // Empty fields each time the dialog opens.
  $effect.pre(() => {
    if (isOpen) {
      untrack(() => {
        versionName = "";
        versionNote = "";
        problem = null;
        openedFrom = document.activeElement;
      });
    }
  });

  function changeOpen(wantsOpen: boolean) {
    if (!wantsOpen && !isTagging) {
      onClose();
    }
  }

  async function tag(event: SubmitEvent) {
    event.preventDefault();
    if (!check.canTag || isTagging) {
      return;
    }
    isTagging = true;
    problem = null;
    try {
      problem = await onTag({ name: versionName.trim(), note: versionNote });
    } finally {
      isTagging = false;
    }
  }

  function returnFocus(event: Event) {
    if (openedFrom?.isConnected === false && focusVersionList()) {
      event.preventDefault();
    }
  }
</script>

<Dialog.Root bind:open={() => isOpen, changeOpen}>
  <!-- In the page, not at its end: portals stack in the order their components were made, and this one
       is made late, so it would cover Save as and the other questions saving first can ask. -->
  <Dialog.Content onCloseAutoFocus={returnFocus} portalProps={{ disabled: true }}>
    <form class="grid min-w-0 gap-4" onsubmit={tag} aria-busy={isTagging}>
      <Dialog.Header>
        <Dialog.Title>{labels.tagVersion}</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          {labels.tagDescription}
        </Dialog.Description>
      </Dialog.Header>
      <div class="grid gap-1.5">
        <label for="version-name" class="text-sm font-medium">{labels.name}</label>
        <!-- svelte-ignore a11y_autofocus -->
        <input
          id="version-name"
          type="text"
          bind:value={versionName}
          autofocus
          required
          autocomplete="off"
          aria-invalid={check.nameProblem !== null}
          aria-describedby={check.nameProblem === null ? undefined : "version-name-problem"}
          class="h-9 {fieldClass}"
        />
        {#if check.nameProblem !== null}
          <p id="version-name-problem" role="alert" class="text-xs text-destructive">
            {check.nameProblem}
          </p>
        {/if}
      </div>
      <div class="grid gap-1.5">
        <label for="version-note" class="text-sm font-medium">{labels.note}</label>
        <textarea
          id="version-note"
          bind:value={versionNote}
          rows="3"
          aria-invalid={check.noteProblem !== null}
          aria-describedby={check.noteProblem === null ? undefined : "version-note-problem"}
          class="max-h-48 min-h-14 resize-y py-2 {fieldClass}"></textarea>
        {#if check.noteProblem !== null}
          <p id="version-note-problem" role="alert" class="text-xs text-destructive">
            {check.noteProblem}
          </p>
        {/if}
      </div>
      {#if problem !== null}
        <p role="alert" class="text-sm wrap-anywhere text-destructive">{problem}</p>
      {/if}
      <Dialog.Footer>
        <Dialog.Close>
          {#snippet child({ props })}
            <Button variant="outline" {...props} disabled={isTagging}>{labels.cancel}</Button>
          {/snippet}
        </Dialog.Close>
        <!-- Not `disabled` while tagging: it keeps the focus, which Save as gives back to it. -->
        <Button
          type="submit"
          disabled={!check.canTag}
          aria-disabled={isTagging}
          class="aria-disabled:opacity-50"
        >
          {isTagging ? labels.tagging : labels.tag}
        </Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
