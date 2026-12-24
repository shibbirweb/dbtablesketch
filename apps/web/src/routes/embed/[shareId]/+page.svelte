<script lang="ts">
  // The embed's route (SH-03.2), the only pages another site may frame (SH-03.3): nothing but the
  // embed may ever show under it.
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import EmbedView from "#lib/features/sharing/embed-view.svelte";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import { SharingClient } from "#lib/server-api/sharing-client.ts";

  const client = new SharingClient(sharingMessages);
  const shareId = $derived(page.params.shareId ?? "");
</script>

{#key shareId}
  <EmbedView
    readDiagram={(entityTag) => client.readSharedDiagram(shareId, entityTag)}
    sharedViewAddress={resolve("/s/[shareId]", { shareId })}
  />
{/key}
