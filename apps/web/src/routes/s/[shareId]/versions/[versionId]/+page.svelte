<script lang="ts">
  // A version of a shared diagram (VH-06.3), open without signing in.
  import { resolve } from "$app/paths";
  import { page } from "$app/state";

  import SharedVersionPage from "#lib/features/sharing/shared-version-page.svelte";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import { SharingClient } from "#lib/server-api/sharing-client.ts";

  const client = new SharingClient(sharingMessages);
  const shareId = $derived(page.params.shareId ?? "");
  const versionId = $derived(page.params.versionId ?? "");
</script>

{#key `${shareId}/${versionId}`}
  <SharedVersionPage
    readVersion={() => client.readVersion(shareId, versionId)}
    sharedViewAddress={resolve("/s/[shareId]", { shareId })}
  />
{/key}
