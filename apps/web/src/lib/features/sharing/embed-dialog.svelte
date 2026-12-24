<script lang="ts">
  // Share > Embed (SH-03.1): the canvas or the docs (DC-06.3) as another page will show them, and the
  // HTML to put them there.
  // Closed, the preview is off the page, so its canvas does not run behind the editor.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { shareMessages } from "#lib/i18n/share-messages.ts";

  import { embedSnippet } from "./embed-snippet.ts";
  import { copyEmbedSnippet, embedAddressOf, type EmbedContent } from "./share-link.ts";

  type Props = {
    isOpen: boolean;
    onClose: () => void;
    shareId: string;
    diagramName: string;
    /**
     * What the preview frames in place of the embed itself, in the design preview; its docs are
     * below it, as the embed's are.
     */
    previewAddress?: string | undefined;
    /** What gets the focus back. */
    opener: HTMLElement | null;
  };

  let { isOpen, onClose, shareId, diagramName, previewAddress, opener }: Props = $props();

  const labels = shareMessages.embed;
  const dialogId = $props.id();
  const snippetFieldId = `${dialogId}-snippet`;
  let snippetField = $state<HTMLTextAreaElement | null>(null);

  const contents = ["canvas", "docs"] as const;
  let shownContent = $state<EmbedContent>("canvas");

  const embedAddress = $derived(embedAddressOf(shareId, shownContent));
  const framedAddress = $derived.by(() => {
    if (previewAddress === undefined) {
      return embedAddress;
    }
    return shownContent === "docs" ? `${previewAddress}/docs` : previewAddress;
  });
  const snippet = $derived(embedSnippet(embedAddress, diagramName));

  async function copySnippet() {
    if (!(await copyEmbedSnippet(snippet))) {
      snippetField?.focus();
      snippetField?.select();
    }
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
    class="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      opener?.focus();
    }}
  >
    <Dialog.Header>
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">{labels.text}</Dialog.Description>
    </Dialog.Header>
    <div role="radiogroup" aria-labelledby="{dialogId}-content" class="grid gap-1.5">
      <span id="{dialogId}-content" class="text-sm font-medium">{labels.content}</span>
      <div class="grid grid-cols-2 gap-2">
        {#each contents as content (content)}
          <label
            class="flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm font-medium has-checked:border-blueprint has-checked:bg-blueprint-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
          >
            <input
              type="radio"
              name="{dialogId}-content"
              value={content}
              bind:group={shownContent}
              class="shrink-0 accent-(--blueprint) outline-none"
            />
            {labels.contents[content]}
          </label>
        {/each}
      </div>
    </div>
    <!-- A frame of its own for each, so the browser's Back does not go through them. -->
    {#key framedAddress}
      <iframe
        src={framedAddress}
        title={labels.preview}
        allow="fullscreen"
        class="h-72 w-full rounded-md border bg-canvas"
      ></iframe>
    {/key}
    <div class="grid min-w-0 gap-1.5">
      <label for={snippetFieldId} class="text-sm font-medium">{labels.snippet}</label>
      <textarea
        bind:this={snippetField}
        id={snippetFieldId}
        readonly
        rows="4"
        value={snippet}
        spellcheck="false"
        class="min-w-0 resize-none rounded-md border bg-background px-3 py-2 font-mono text-xs break-all focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
        onfocus={(event) => event.currentTarget.select()}></textarea>
      <Button class="justify-self-start" onclick={() => void copySnippet()}>
        {shareMessages.copy}
      </Button>
    </div>
  </Dialog.Content>
</Dialog.Root>
