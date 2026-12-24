<script lang="ts">
  // Leads from a column's row to the column on the canvas (CO-16.2). It shows as Copy link beside it
  // does: when the row is hovered or has the focus, and always where nothing can hover.
  import LocateIcon from "@lucide/svelte/icons/locate";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { docsMessages } from "#lib/i18n/docs-messages.ts";

  type Props = {
    /** The editor's address that shows it, resolved. */
    address: string;
    /** The column, for the link's name. */
    name: string;
  };

  let { address, name }: Props = $props();
</script>

<Button
  variant="ghost"
  size="icon-xs"
  class="text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
  href={address}
  aria-label={docsMessages.showNameOnCanvas(name)}
  title={docsMessages.showOnCanvas}
>
  <LocateIcon aria-hidden="true" />
</Button>
