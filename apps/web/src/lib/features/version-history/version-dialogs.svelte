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
    onTag: (input: VersionInput) => Promise<void>;
    onRestore: (version: VersionSummary, isCurrentTaggedFirst: boolean) => Promise<void>;
    onDelete: (version: VersionSummary) => Promise<void>;
  };

  let { openDialog, onClose, onTag, onRestore, onDelete }: Props = $props();
</script>

<TagVersionDialog isOpen={openDialog?.kind === "tag"} {onClose} {onTag} />
<RestoreVersionDialog
  version={openDialog?.kind === "restore" ? openDialog.version : null}
  {onClose}
  {onRestore}
/>
<DeleteVersionDialog
  version={openDialog?.kind === "delete" ? openDialog.version : null}
  {onClose}
  {onDelete}
/>
