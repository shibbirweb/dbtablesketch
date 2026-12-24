<script lang="ts">
  // Save to account in the playground's top bar (PG-03.1), shared by the design preview and the
  // real editor. On a narrow screen it is only its icon, and on a phone only in the File menu.
  import CloudUploadIcon from "@lucide/svelte/icons/cloud-upload";

  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  type Props = {
    /** The diagram is being moved. */
    isBusy?: boolean;
    isDisabled?: boolean;
    onclick: () => void;
  };

  let { isBusy = false, isDisabled = false, onclick }: Props = $props();

  const label = $derived(
    isBusy ? editorMessages.saveToAccount.saving : editorMessages.saveToAccount.save,
  );
</script>

<button
  type="button"
  class="mr-1 hidden items-center gap-1.5 rounded-md border border-blueprint/40 bg-blueprint-soft px-2.5 py-1 text-xs font-medium whitespace-nowrap text-blueprint hover:border-blueprint focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none disabled:cursor-not-allowed md:flex"
  title={editorMessages.saveToAccount.hint}
  aria-label={label}
  aria-busy={isBusy}
  disabled={isBusy || isDisabled}
  {onclick}
>
  <CloudUploadIcon aria-hidden="true" class="size-3.5" /><span class="hidden xl:inline"
    >{label}</span
  >
</button>
