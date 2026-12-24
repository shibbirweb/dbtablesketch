<script lang="ts">
  // A version opened from the shared view (VH-06.3): the version's own page (VH-03.1) without
  // Restore. A version that is not there and a diagram that is not shared look the same, as the
  // server's answers do (VH-06.2).
  import { compareVersionAddress } from "#lib/features/version-history/version-addresses.ts";
  import VersionPage from "#lib/features/version-history/version-page.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import { StorageError, storageProblemOf } from "#lib/storage/storage-adapter.ts";
  import type { LoadedVersion } from "#lib/storage/version-storage.ts";

  import SharedMessagePage from "./shared-message-page.svelte";

  type Props = {
    /** Null when there is no such version or the diagram is not shared. */
    readVersion: () => Promise<LoadedVersion | null>;
    sharedViewAddress: string;
  };

  let { readVersion, sharedViewAddress }: Props = $props();

  async function loadVersion(): Promise<LoadedVersion> {
    const version = await readVersion();
    if (version === null) {
      throw new StorageError("not_found", sharingMessages.versionNotSharedTitle);
    }
    return version;
  }
</script>

<VersionPage
  {loadVersion}
  compareAddressOf={(versionId) => compareVersionAddress(sharedViewAddress, versionId)}
  titleBefore={sharingMessages.bar}
>
  {#snippet unopened(error)}
    {#if error === null}
      <main class="flex min-h-dvh items-center justify-center p-6">
        <p class="text-muted-foreground" role="status">{messages.editorStates.loading}</p>
      </main>
    {:else if storageProblemOf(error) === "not_found"}
      <SharedMessagePage
        title={sharingMessages.versionNotSharedTitle}
        text={sharingMessages.versionNotSharedText}
      />
    {:else}
      <SharedMessagePage title={sharingMessages.versionNotOpenedTitle} text={error.message} />
    {/if}
  {/snippet}
</VersionPage>
