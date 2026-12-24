<script lang="ts">
  // The docs of a public diagram, the overview and each table's page (DC-06.1), open without signing
  // in.
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import SharedDocs from "#lib/features/sharing/shared-docs.svelte";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import { SharingClient } from "#lib/server-api/sharing-client.ts";

  const client = new SharingClient(sharingMessages);
  const shareId = $derived(page.params.shareId ?? "");
</script>

{#key shareId}
  <SharedDocs
    readDiagram={(entityTag) => client.readSharedDiagram(shareId, entityTag)}
    docsAddress={resolve("/s/[shareId]/docs/[...tablePath]", { shareId, tablePath: "" })}
    sharedViewAddress={resolve("/s/[shareId]", { shareId })}
  />
{/key}
