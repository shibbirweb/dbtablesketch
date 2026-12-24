<script lang="ts">
  // The shared view's route (SH-01.5; 11-ui-architecture.md, Routes), open without signing in.
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import SharedView from "#lib/features/sharing/shared-view.svelte";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import { SharingClient } from "#lib/server-api/sharing-client.ts";

  const client = new SharingClient(sharingMessages);
  const shareId = $derived(page.params.shareId ?? "");
</script>

{#key shareId}
  <SharedView
    readDiagram={(entityTag) => client.readSharedDiagram(shareId, entityTag)}
    isOwnDiagram={(diagramId) => client.isOwnDiagram(diagramId)}
    versions={{
      list: () => client.listVersions(shareId),
      read: (versionId) => client.readVersion(shareId, versionId),
      addressOf: (versionId) =>
        resolve("/s/[shareId]/versions/[versionId]", { shareId, versionId }),
    }}
    docsAddress={resolve("/s/[shareId]/docs/[...tablePath]", { shareId, tablePath: "" })}
  />
{/key}
