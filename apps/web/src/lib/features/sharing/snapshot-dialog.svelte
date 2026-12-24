<script lang="ts">
  // Share > Snapshot link in the static build (PG-07.1): a link that holds the diagram as it is
  // when the dialog opens. A diagram too large for a link is sent as a file instead (PG-07.2).
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { untrack } from "svelte";

  import { resolve } from "$app/paths";

  import { snapshotLinkOf } from "#lib/features/diagram-links/snapshot-link.ts";
  import { shareMessages } from "#lib/i18n/share-messages.ts";

  import { copySnapshotLink } from "./share-link.ts";

  type Props = {
    isOpen: boolean;
    onClose: () => void;
    readDocument: () => Promise<ArrayBuffer>;
    saveToFile: () => void;
    /** What gets the focus back. */
    opener: HTMLElement | null;
  };

  let { isOpen, onClose, readDocument, saveToFile, opener }: Props = $props();

  type SnapshotState =
    | { kind: "making" }
    | { kind: "made"; link: string }
    | { kind: "too_large" }
    | { kind: "failed"; reason: string };

  const labels = shareMessages.snapshot;
  const dialogId = $props.id();
  const linkFieldId = `${dialogId}-link`;
  let linkField = $state<HTMLInputElement | null>(null);
  let snapshot = $state.raw<SnapshotState>({ kind: "making" });
  /** Save as takes the focus itself, so it does not go back to Share then. */
  let isSavingToFile = false;

  // Each opening takes the diagram as it is then; one that was closed meanwhile changes nothing.
  $effect(() => {
    if (!isOpen) {
      return;
    }
    let isCurrent = true;
    untrack(() => {
      isSavingToFile = false;
      snapshot = { kind: "making" };
      void makeSnapshot().then((made) => {
        if (isCurrent) {
          snapshot = made;
        }
      });
    });
    return () => (isCurrent = false);
  });

  async function makeSnapshot(): Promise<SnapshotState> {
    try {
      const appAddress = new URL(resolve("/"), location.origin).href;
      const link = await snapshotLinkOf(await readDocument(), appAddress);
      return link === null ? { kind: "too_large" } : { kind: "made", link };
    } catch (error) {
      return { kind: "failed", reason: (error as Error).message };
    }
  }

  async function copyLink(link: string) {
    if (!(await copySnapshotLink(link))) {
      linkField?.focus();
      linkField?.select();
    }
  }

  function sendAsFile() {
    isSavingToFile = true;
    onClose();
    saveToFile();
  }
</script>

<Dialog.Root
  open={isOpen}
  onOpenChange={(isNowOpen) => {
    if (!isNowOpen) {
      onClose();
    }
  }}
>
  <Dialog.Content
    class="max-h-[90vh] overflow-y-auto sm:max-w-md"
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      if (!isSavingToFile) {
        opener?.focus();
      }
    }}
  >
    <Dialog.Header>
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">{labels.text}</Dialog.Description>
    </Dialog.Header>
    {#if snapshot.kind === "making"}
      <p role="status" class="text-sm text-muted-foreground">{labels.making}</p>
    {:else if snapshot.kind === "made"}
      {@const { link } = snapshot}
      <div class="grid gap-1.5">
        <label for={linkFieldId} class="text-sm font-medium">{shareMessages.link}</label>
        <div class="flex gap-2">
          <input
            bind:this={linkField}
            id={linkFieldId}
            type="text"
            readonly
            value={link}
            aria-describedby="{linkFieldId}-hint"
            class="h-8 min-w-0 flex-1 rounded-md border bg-background px-3 font-mono text-xs focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
            onfocus={(event) => event.currentTarget.select()}
          />
          <Button onclick={() => void copyLink(link)}>{shareMessages.copy}</Button>
        </div>
        <p id="{linkFieldId}-hint" class="text-xs text-muted-foreground">{labels.linkHint}</p>
      </div>
    {:else if snapshot.kind === "too_large"}
      <div class="grid gap-3">
        <div class="grid gap-1">
          <p role="alert" class="text-sm font-medium">{labels.tooLarge}</p>
          <p class="text-sm text-muted-foreground">{labels.sendFile}</p>
        </div>
        <Button class="justify-self-start" onclick={sendAsFile}>{labels.saveToFile}</Button>
      </div>
    {:else}
      <div role="alert" class="grid gap-1 text-sm">
        <p class="font-medium">{labels.notMade}</p>
        <p class="wrap-anywhere text-muted-foreground">{snapshot.reason}</p>
      </div>
    {/if}
  </Dialog.Content>
</Dialog.Root>
