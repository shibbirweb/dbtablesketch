<script lang="ts">
  // Version history's dialogs, one open at a time. The editor renders them beside its other
  // dialogs, not in the History panel, so they work with the panel closed.
  import type { VersionInput, VersionSummary } from "#lib/storage/version-storage.ts";

  import DeleteVersionDialog from "./delete-version-dialog.svelte";
  import RestoreVersionDialog from "./restore-version-dialog.svelte";
  import TagVersionDialog from "./tag-version-dialog.svelte";
  import type { VersionDialog } from "./version-dialog.ts";

  type Props = {
    openDialog: VersionDialog | null;
    onClose: () => void;
    /** Tag and Delete resolve to why it did not work, which the dialog says, or to null. */
    onTag: (input: VersionInput) => Promise<string | null>;
    /** Left out while the page cannot restore; it then never opens the question. */
    onRestore?: (version: VersionSummary, isCurrentTaggedFirst: boolean) => Promise<void>;
    onDelete: (version: VersionSummary) => Promise<string | null>;
  };

  let { openDialog, onClose, onTag, onRestore, onDelete }: Props = $props();
</script>

<TagVersionDialog isOpen={openDialog?.kind === "tag"} {onClose} {onTag} />
{#if onRestore}
  <RestoreVersionDialog
    version={openDialog?.kind === "restore" ? openDialog.version : null}
    {onClose}
    {onRestore}
  />
{/if}
<DeleteVersionDialog
  version={openDialog?.kind === "delete" ? openDialog.version : null}
  {onClose}
  {onDelete}
/>
