<script lang="ts" module>
  /** A point on the screen the menu can open at, as bits-ui measures an anchor. */
  export type MenuAnchor = { getBoundingClientRect: () => DOMRect };
</script>

<script lang="ts">
  // A card's menu (DM-11.3): Open, Open in a new tab, Edit, Make a copy and Delete, in that order.
  // The card opens the same menu at the pointer on a right-click by setting `anchor` and `open`;
  // with no anchor it opens below its own button. Edit and Make a copy stay disabled until the
  // card is given their handlers.
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";

  import { goto } from "$app/navigation";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { messages } from "#lib/i18n/en.ts";
  import type { DashboardDiagram } from "#lib/storage/server-storage.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  type Props = {
    diagram: DashboardDiagram;
    onDelete: (diagram: DashboardDiagram) => void;
    onEdit?: (diagram: DashboardDiagram) => void;
    onMakeCopy?: (diagram: DashboardDiagram) => void;
    open?: boolean;
    /** Where the menu opens; null opens it at its button. */
    anchor?: MenuAnchor | null;
    /** Where focus goes when the menu closes; null gives it back to the menu button. */
    focusAfterClose?: HTMLElement | null;
  };

  let {
    diagram,
    onDelete,
    onEdit,
    onMakeCopy,
    open = $bindable(false),
    anchor = $bindable(null),
    focusAfterClose = $bindable(null),
  }: Props = $props();

  // A menu opened from the card's link or star by Shift+F10 gives focus back to that element.
  function returnFocus(event: Event) {
    const focusTarget = focusAfterClose;
    if (focusTarget && focusTarget.isConnected) {
      event.preventDefault();
      focusTarget.focus();
    }
  }

  const place = useDiagramPlace();
  const diagramPath = $derived(place.diagramPath(diagram.id));
</script>

<!-- The anchor goes back to the button once the menu has finished closing, so it never jumps
     while it fades out; so does the element focus returns to. -->
<DropdownMenu.Root
  bind:open
  onOpenChangeComplete={(isOpen) => {
    if (!isOpen) {
      anchor = null;
      focusAfterClose = null;
    }
  }}
>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <Button
        {...props}
        variant="ghost"
        size="icon-sm"
        class="bg-card/80 text-muted-foreground opacity-0 backdrop-blur-sm group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-card focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100"
        aria-label={messages.dashboard.diagramActions}
        data-diagram-menu-button
      >
        <EllipsisIcon aria-hidden="true" class="size-4" />
      </Button>
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content
    align="end"
    class="w-44"
    customAnchor={anchor}
    onCloseAutoFocus={returnFocus}
    data-diagram-menu
  >
    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved -->
    <DropdownMenu.Item onSelect={() => void goto(diagramPath)}>
      {messages.dashboard.open}
    </DropdownMenu.Item>
    <DropdownMenu.Item onSelect={() => window.open(diagramPath, "_blank", "noopener")}>
      {messages.dashboard.openInNewTab}
    </DropdownMenu.Item>
    <DropdownMenu.Item disabled={!onEdit} onSelect={() => onEdit?.(diagram)}>
      {messages.dashboard.edit}
    </DropdownMenu.Item>
    <DropdownMenu.Item disabled={!onMakeCopy} onSelect={() => onMakeCopy?.(diagram)}>
      {messages.dashboard.makeCopy}
    </DropdownMenu.Item>
    <DropdownMenu.Separator />
    <DropdownMenu.Item variant="destructive" onSelect={() => onDelete(diagram)}>
      {messages.dashboard.delete}
    </DropdownMenu.Item>
  </DropdownMenu.Content>
</DropdownMenu.Root>
