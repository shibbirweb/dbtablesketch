<script lang="ts">
  // The context menu of a relationship line (RL-05.1, SE-05): opens at the pointer on a
  // right-click and offers Delete, one undo step. The menu takes focus, so the arrow keys, Enter
  // and Escape work in it.
  import Trash2Icon from "@lucide/svelte/icons/trash-2";
  import type { Id } from "@dbtablesketch/core-protocol";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { useRelationshipActions } from "#lib/commands/relationship-actions.svelte.ts";
  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { messages } from "#lib/i18n/en.ts";

  type Props = {
    relationshipId: Id;
    /** Where the menu opens, in pixels inside the canvas. */
    x: number;
    y: number;
    onClose: () => void;
  };

  let { relationshipId, x, y, onClose }: Props = $props();

  const actions = useRelationshipActions();
  let isOpen = $state(true);
</script>

<DropdownMenu.Root
  bind:open={isOpen}
  onOpenChange={(open) => {
    if (!open) {
      onClose();
    }
  }}
>
  <DropdownMenu.Trigger
    class="pointer-events-none absolute size-px opacity-0"
    style="left: {x}px; top: {y}px;"
    tabindex={-1}
    aria-hidden="true"
  />
  <DropdownMenu.Content
    class="w-48"
    align="start"
    aria-label={messages.relationshipEditing.menu}
    data-testid="relationship-context-menu"
  >
    <DropdownMenu.Item
      variant="destructive"
      disabled={!actions.isEditable}
      onSelect={() => void actions.deleteRelationship(relationshipId)}
    >
      <Trash2Icon aria-hidden="true" />{messages.relationshipEditing.deleteRelationship}
      <DropdownMenu.Shortcut class="font-mono tracking-normal">
        {formatShortcut("Delete")}
      </DropdownMenu.Shortcut>
    </DropdownMenu.Item>
  </DropdownMenu.Content>
</DropdownMenu.Root>
