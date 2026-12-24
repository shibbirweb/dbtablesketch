<script lang="ts">
  // What the code editor's header does with the code: Format (CM-08.2), Download (CM-10.2) and a
  // menu with Copy DBML link (CM-11.1).
  import DownloadIcon from "@lucide/svelte/icons/download";
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
  import TextAlignStartIcon from "@lucide/svelte/icons/text-align-start";

  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { formatShortcut } from "#lib/commands/shortcut-format.ts";
  import { formatCodeShortcut } from "#lib/commands/shortcuts.ts";
  import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";

  import type { CodeActions } from "./code-actions.ts";

  type Props = {
    actions: CodeActions;
    /** Whether there is a text to act on. */
    isTextReady: boolean;
    isReadOnly: boolean;
  };

  let { actions, isTextReady, isReadOnly }: Props = $props();

  const labels = codeModeMessages.actions;
  const buttonsId = $props.id();
  const reasonId = `${buttonsId}-reason`;
  const buttonClass =
    "rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-default aria-disabled:opacity-50 data-[state=open]:bg-accent data-[state=open]:text-foreground";
</script>

{#if !isReadOnly}
  <!-- It keeps the focus while there are errors, so its reason can be read. -->
  <button
    type="button"
    class={buttonClass}
    aria-label={labels.format}
    title={actions.formatProblem ?? `${labels.format} (${formatShortcut(formatCodeShortcut)})`}
    disabled={!isTextReady}
    aria-disabled={actions.formatProblem !== null}
    aria-describedby={actions.formatProblem === null ? undefined : reasonId}
    onclick={() => void actions.format()}
  >
    <TextAlignStartIcon aria-hidden="true" class="size-4" />
  </button>
  {#if actions.formatProblem !== null}
    <span id={reasonId} class="sr-only">{actions.formatProblem}</span>
  {/if}
{/if}
<button
  type="button"
  class={buttonClass}
  aria-label={labels.download}
  title={labels.download}
  disabled={!isTextReady}
  onclick={() => void actions.download()}
>
  <DownloadIcon aria-hidden="true" class="size-4" />
</button>
<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class={buttonClass}
    aria-label={labels.more}
    title={labels.more}
    disabled={!isTextReady}
  >
    <EllipsisIcon aria-hidden="true" class="size-4" />
  </DropdownMenu.Trigger>
  <DropdownMenu.Content align="end" class="w-48">
    <DropdownMenu.Item onSelect={() => void actions.copyLink()}>{labels.copyLink}</DropdownMenu.Item
    >
  </DropdownMenu.Content>
</DropdownMenu.Root>
