<script lang="ts">
  // Share > Snapshot link on a diagram kept in this browser. In the static build the link holds the
  // diagram as it is when the dialog opens (PG-07.1); in a server's playground Create snapshot link
  // sends the diagram as it is then (PG-07.3). One too large is sent as a file instead (PG-07.2).
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";
  import { tick, untrack } from "svelte";

  import { shareMessages } from "#lib/i18n/share-messages.ts";

  import { copySnapshotLink } from "./share-link.ts";
  import type { MadeSnapshotLink, SnapshotLinkMaker } from "./snapshot-link-maker.ts";

  type Props = {
    isOpen: boolean;
    onClose: () => void;
    linkMaker: SnapshotLinkMaker;
    readDocument: () => Promise<ArrayBuffer>;
    saveToFile: () => void;
    /** What gets the focus back. */
    opener: HTMLElement | null;
  };

  let { isOpen, onClose, linkMaker, readDocument, saveToFile, opener }: Props = $props();

  type SnapshotState = { kind: "not_asked" } | { kind: "making" } | MadeSnapshotLink;

  const labels = shareMessages.snapshot;
  const dialogId = $props.id();
  const linkFieldId = `${dialogId}-link`;
  let linkField = $state<HTMLInputElement | null>(null);
  let snapshot = $state.raw<SnapshotState>({ kind: "making" });
  /** Save as takes the focus itself, so it does not go back to Share then. */
  let isSavingToFile = false;
  /** Counts the times the dialog was opened: a link made for an earlier one changes nothing. */
  let openingCount = 0;

  $effect(() => {
    if (!isOpen) {
      return;
    }
    untrack(() => {
      isSavingToFile = false;
      snapshot = { kind: "not_asked" };
      if (!linkMaker.isAskedFirst) {
        void makeSnapshot();
      }
    });
    return () => (openingCount += 1);
  });

  /** Makes a link of the diagram as it is now. */
  async function makeSnapshot(): Promise<void> {
    if (snapshot.kind === "making") {
      return;
    }
    const opening = openingCount;
    snapshot = { kind: "making" };
    let made: MadeSnapshotLink;
    try {
      made = await linkMaker.makeLink(await readDocument());
    } catch (error) {
      made = { kind: "failed", reason: (error as Error).message };
    }
    if (opening !== openingCount) {
      return;
    }
    snapshot = made;
    if (linkMaker.isAskedFirst && made.kind === "made") {
      // The button that had the focus is gone.
      await tick();
      linkField?.focus();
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
      <Dialog.Description class="text-sm text-muted-foreground">
        {linkMaker.labels.text}
      </Dialog.Description>
    </Dialog.Header>
    {#if snapshot.kind === "made"}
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
        <p id="{linkFieldId}-hint" class="text-xs text-muted-foreground">
          {linkMaker.labels.linkHint}
        </p>
      </div>
    {:else if snapshot.kind === "too_large"}
      <div class="grid gap-3">
        <div class="grid gap-1">
          <p role="alert" class="text-sm font-medium">{linkMaker.labels.tooLarge}</p>
          <p class="text-sm text-muted-foreground">{labels.sendFile}</p>
        </div>
        <Button class="justify-self-start" onclick={sendAsFile}>{labels.saveToFile}</Button>
      </div>
    {:else}
      {#if snapshot.kind === "failed"}
        <div role="alert" class="grid gap-1 text-sm">
          <p class="font-medium">{labels.notMade}</p>
          <p class="wrap-anywhere text-muted-foreground">{snapshot.reason}</p>
        </div>
      {/if}
      {#if linkMaker.isAskedFirst}
        <Button
          class="justify-self-start"
          aria-busy={snapshot.kind === "making"}
          onclick={() => void makeSnapshot()}
        >
          {snapshot.kind === "making" ? labels.making : labels.create}
        </Button>
      {:else if snapshot.kind === "making"}
        <p role="status" class="text-sm text-muted-foreground">{labels.making}</p>
      {/if}
    {/if}
  </Dialog.Content>
</Dialog.Root>
