<script lang="ts">
  // Copies the link of a table's page or of a column (DC-04.1). It shows when the element with the
  // `group` class around it is hovered or has the focus, and always where nothing can hover.
  import LinkIcon from "@lucide/svelte/icons/link";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { copyText } from "#lib/features/sharing/copy-text.ts";
  import { docsMessages } from "#lib/i18n/docs-messages.ts";

  type Props = {
    /** The address inside the app, resolved. */
    address: string;
    /** The table or the column, for the button's name. */
    name: string;
  };

  let { address, name }: Props = $props();

  function copyLink() {
    const link = new URL(address, location.origin).href;
    void copyText(link, {
      copied: docsMessages.linkCopied,
      notCopied: docsMessages.linkNotCopied,
      copyByHand: docsMessages.copyByHand(link),
    });
  }
</script>

<Button
  variant="ghost"
  size="icon-xs"
  class="text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
  aria-label={docsMessages.copyLinkTo(name)}
  title={docsMessages.copyLink}
  onclick={copyLink}
>
  <LinkIcon aria-hidden="true" />
</Button>
