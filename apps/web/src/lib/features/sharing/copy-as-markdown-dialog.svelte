<script lang="ts">
  // Share > Copy as Markdown (SH-04.1): the diagram's link, and its image with the link, as text for
  // a README or a pull request.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { shareMessages } from "#lib/i18n/share-messages.ts";

  import { markdownImageWithLink, markdownLink } from "./markdown-texts.ts";
  import { copyMarkdown, shareImageAddressOf, shareLinkOf } from "./share-link.ts";

  type Props = {
    isOpen: boolean;
    onClose: () => void;
    shareId: string;
    diagramName: string;
    /** What gets the focus back. */
    opener: HTMLElement | null;
  };

  let { isOpen, onClose, shareId, diagramName, opener }: Props = $props();

  const labels = shareMessages.markdown;
  const dialogId = $props.id();

  const shareLink = $derived(shareLinkOf(shareId));
  const choices = $derived([
    {
      fieldId: `${dialogId}-link`,
      label: labels.link,
      copyLabel: labels.copyLink,
      markdown: markdownLink(diagramName, shareLink),
    },
    {
      fieldId: `${dialogId}-image`,
      label: labels.imageWithLink,
      copyLabel: labels.copyImageWithLink,
      markdown: markdownImageWithLink(diagramName, shareImageAddressOf(shareId), shareLink),
    },
  ]);

  async function copyChoice(markdown: string, fieldId: string) {
    if (!(await copyMarkdown(markdown))) {
      const field = document.getElementById(fieldId) as HTMLTextAreaElement | null;
      field?.focus();
      field?.select();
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
    class="max-h-[90vh] overflow-y-auto sm:max-w-xl"
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      opener?.focus();
    }}
  >
    <Dialog.Header>
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">{labels.text}</Dialog.Description>
    </Dialog.Header>
    {#each choices as choice (choice.fieldId)}
      <div class="grid min-w-0 gap-1.5">
        <label for={choice.fieldId} class="text-sm font-medium">{choice.label}</label>
        <textarea
          id={choice.fieldId}
          readonly
          rows="3"
          value={choice.markdown}
          spellcheck="false"
          class="min-w-0 resize-none rounded-md border bg-background px-3 py-2 font-mono text-xs break-all focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
          onfocus={(event) => event.currentTarget.select()}></textarea>
        <Button
          class="justify-self-start"
          aria-label={choice.copyLabel}
          onclick={() => void copyChoice(choice.markdown, choice.fieldId)}
        >
          {shareMessages.copy}
        </Button>
      </div>
    {/each}
  </Dialog.Content>
</Dialog.Root>
