<script lang="ts">
  // The page of a snapshot link (PG-07.5): what the server says about the id in the address, and where
  // Open a copy opens it.
  import { page } from "$app/state";

  import { useOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import { SnapshotClient } from "#lib/server-api/snapshot-client.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { openCopyForVisitor } from "./open-snapshot-copy.ts";
  import SnapshotView from "./snapshot-view.svelte";

  const client = new SnapshotClient(sharingMessages);
  const place = useDiagramPlace();
  const handOff = useOpenedFileHandOff();
  const snapshotId = $derived(page.params.snapshotId ?? "");
</script>

{#key snapshotId}
  <SnapshotView
    readSnapshot={() => client.readSnapshot(snapshotId)}
    openCopy={(document) => openCopyForVisitor(place, handOff, { snapshotId, document })}
  />
{/key}
