<script lang="ts">
  // The docs embed (DC-06.3), which another site may frame (SH-03.3): nothing but these docs may be
  // reached in the frame. The shared docs open in a new tab.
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
    docsAddress={resolve("/embed/[shareId]/docs/[...tablePath]", { shareId, tablePath: "" })}
    sharedViewAddress={null}
    inAppDocsAddress={resolve("/s/[shareId]/docs/[...tablePath]", { shareId, tablePath: "" })}
  />
{/key}
