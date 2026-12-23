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
    /** Tag, Restore and Delete resolve to why it did not work, which the dialog says, or to null. */
    onTag: (input: VersionInput) => Promise<string | null>;
    onRestore: (version: VersionSummary, isCurrentTaggedFirst: boolean) => Promise<string | null>;
    onDelete: (version: VersionSummary) => Promise<string | null>;
    /** The versions known to be a newer app's, which cannot be restored (VH-04.4). */
    newerVersionIds?: readonly string[];
  };

  let { openDialog, onClose, onTag, onRestore, onDelete, newerVersionIds }: Props = $props();
</script>

<TagVersionDialog isOpen={openDialog?.kind === "tag"} {onClose} {onTag} />
<RestoreVersionDialog
  version={openDialog?.kind === "restore" ? openDialog.version : null}
  isFromNewerApp={openDialog?.kind === "restore" &&
    (newerVersionIds?.includes(openDialog.version.id) ?? false)}
  {onClose}
  {onRestore}
/>
<DeleteVersionDialog
  version={openDialog?.kind === "delete" ? openDialog.version : null}
  {onClose}
  {onDelete}
/>
