<script lang="ts">
  // The search in the docs' bar (DC-03.1): a button, and Ctrl/Cmd+K anywhere in the docs.
  import SearchIcon from "@lucide/svelte/icons/search";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { matchesShortcut } from "#lib/commands/shortcuts.ts";
  import { docsMessages } from "#lib/i18n/docs-messages.ts";

  import type { DocsDescription } from "./docs-description.ts";
  import DocsSearchField from "./docs-search-field.svelte";

  type Props = {
    description: DocsDescription;
    docsAddress: string;
    onOpen: (address: string) => void;
  };

  let { description, docsAddress, onOpen }: Props = $props();

  const searchShortcut = "Mod+k";
  const labels = docsMessages.search;

  let isOpen = $state(false);
  /** The chosen address; it opens once the dialog has closed and lets go of the focus. */
  let chosenAddress: string | null = null;

  function handleKeyDown(event: KeyboardEvent) {
    if (matchesShortcut(event, searchShortcut)) {
      event.preventDefault();
      isOpen = true;
    }
  }

  function handleCloseAutoFocus(event: Event) {
    const address = chosenAddress;
    chosenAddress = null;
    if (address !== null) {
      event.preventDefault();
      onOpen(address);
    }
  }
</script>

<svelte:window onkeydown={handleKeyDown} />

<Button
  variant="outline"
  size="sm"
  aria-haspopup="dialog"
  aria-keyshortcuts="Control+K Meta+K"
  onclick={() => (isOpen = true)}
>
  <SearchIcon aria-hidden="true" />
  <span class="sr-only sm:not-sr-only">{labels.open}</span>
  <kbd aria-hidden="true" class="hidden font-mono text-xs text-muted-foreground sm:inline"
    >{formatShortcut("Mod+K")}</kbd
  >
</Button>

<!-- Without the lock on the page's scroll, whose styles every element takes over: with 2,000 tables on
  the page that is a task of 90 ms (DC-01.6). -->
<Dialog.Root bind:open={isOpen}>
  <Dialog.Content
    class="top-[18%] translate-y-0 gap-0 p-0 sm:max-w-lg"
    showCloseButton={false}
    preventScroll={false}
    onCloseAutoFocus={handleCloseAutoFocus}
  >
    <Dialog.Title class="sr-only">{labels.title}</Dialog.Title>
    <Dialog.Description class="sr-only">{labels.description}</Dialog.Description>
    <DocsSearchField
      {description}
      {docsAddress}
      onOpen={(address) => {
        chosenAddress = address;
        isOpen = false;
      }}
    />
  </Dialog.Content>
</Dialog.Root>
