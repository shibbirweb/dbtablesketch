<script lang="ts">
  // A tagged version, read-only, on a page of its own (VH-03, VH-06.3): its document in a core
  // session of its own under the version's bar. It takes no tab lock, keeps no recovery draft and
  // saves nothing, so the diagram stays editable in the tab that has it open (VH-03.2). An older
  // version is upgraded as it is opened, in memory only (VH-04.4).
  import { onMount, type Snippet } from "svelte";

  import { appVersion } from "#lib/app-info.ts";
  import { startCoreWorker } from "#lib/core";
  import ReadOnlyCanvas from "#lib/features/shell/read-only-canvas.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";
  import type { LoadedVersion, VersionSummary } from "#lib/storage/version-storage.ts";

  import VersionBar from "./version-bar.svelte";

  type Props = {
    /** Reads the version, from the build's storage, a shared diagram or the design preview. */
    loadVersion: () => Promise<LoadedVersion>;
    /** The editor's address that asks to restore a version; without it there is no Restore. */
    restoreAddressOf?: (versionId: string) => string;
    compareAddressOf: (versionId: string) => string;
    /** The page's title until the version is there. */
    titleBefore: string;
    /** Shown until the version is there: null while it opens, then why it could not be opened. */
    unopened: Snippet<[Error | null]>;
  };

  let { loadVersion, restoreAddressOf, compareAddressOf, titleBefore, unopened }: Props = $props();

  const session = new CoreSession(startCoreWorker());
  let version = $state.raw<VersionSummary | null>(null);
  let problem = $state.raw<Error | null>(null);

  async function openVersion(): Promise<void> {
    // Both start at once; a version that is not there is told before the core has loaded.
    const starting = session.start(appVersion);
    starting.catch(() => undefined);
    const loaded = await loadVersion();
    await starting;
    await session.open(loaded.bytes);
    version = loaded.summary;
  }

  onMount(() => {
    let isClosed = false;
    openVersion().catch((error: Error) => {
      if (!isClosed) {
        problem = error;
      }
    });
    return () => {
      isClosed = true;
      session.close();
    };
  });
</script>

<svelte:head>
  <title>{version?.name ?? titleBefore} | {messages.appName}</title>
</svelte:head>

{#if version === null}
  {@render unopened(problem)}
{:else}
  <div class="flex h-dvh flex-col overflow-hidden">
    <VersionBar
      {version}
      restoreAddress={restoreAddressOf?.(version.id) ?? null}
      compareAddress={compareAddressOf(version.id)}
      isFromNewerApp={session.isReadOnly}
    />
    <main class="flex min-h-0 min-w-0 flex-1">
      <ReadOnlyCanvas {session} />
    </main>
  </div>
{/if}
