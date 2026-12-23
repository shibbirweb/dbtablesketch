<script lang="ts">
  // A tagged version, read-only, on a page of its own (VH-03): its document in a core session of
  // its own under the version's bar. It takes no tab lock, keeps no recovery draft and saves
  // nothing, so the diagram stays editable in the tab that has it open (VH-03.2). An older version
  // is upgraded as it is opened, in memory only (VH-04.4).
  import { onMount } from "svelte";

  import { resolve } from "$app/paths";

  import { appVersion, isServerMode } from "#lib/app-info.ts";
  import { startCoreWorker } from "#lib/core";
  import EditorStatePage from "#lib/features/shell/editor-state-page.svelte";
  import ReadOnlyCanvas from "#lib/features/shell/read-only-canvas.svelte";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";
  import { storageProblemOf } from "#lib/storage/storage-adapter.ts";
  import type { LoadedVersion, VersionSummary } from "#lib/storage/version-storage.ts";

  import { compareVersionAddress, restoreVersionAddress } from "./version-addresses.ts";
  import VersionBar from "./version-bar.svelte";

  type Props = {
    diagramId: string;
    versionId: string;
    /** Reads the version, from the build's storage or the design preview's sample. */
    loadVersion: (diagramId: string, versionId: string) => Promise<LoadedVersion>;
    /** Whether the editor behind it can compare versions (VH-05). */
    isCompareOffered?: boolean;
  };

  let { diagramId, versionId, loadVersion, isCompareOffered = false }: Props = $props();
  const labels = editorMessages.versionHistory;

  const session = new CoreSession(startCoreWorker());
  let version = $state.raw<VersionSummary | null>(null);
  let problem = $state.raw<{ title: string; text: string } | null>(null);

  async function openVersion(): Promise<void> {
    // Both start at once; a version that is not there is told before the core has loaded.
    const starting = session.start(appVersion);
    starting.catch(() => undefined);
    const loaded = await loadVersion(diagramId, versionId);
    await starting;
    await session.open(loaded.bytes);
    version = loaded.summary;
  }

  onMount(() => {
    let isClosed = false;
    openVersion().catch((error: unknown) => {
      if (isClosed) {
        return;
      }
      problem =
        storageProblemOf(error) === "not_found"
          ? {
              title: isServerMode
                ? labels.versionNotFoundOnServerTitle
                : labels.versionNotFoundTitle,
              text: isServerMode ? labels.versionNotFoundOnServerText : labels.versionNotFoundText,
            }
          : { title: labels.versionNotOpenedTitle, text: (error as Error).message };
    });
    return () => {
      isClosed = true;
      session.close();
    };
  });
</script>

<svelte:head>
  <title>{version?.name ?? messages.editorTitle(diagramId)} | {messages.appName}</title>
</svelte:head>

{#if version === null}
  <EditorStatePage {problem} />
{:else}
  <div class="flex h-dvh flex-col overflow-hidden">
    <VersionBar
      {version}
      restoreAddress={restoreVersionAddress(resolve("/d/[id]", { id: diagramId }), version.id)}
      compareAddress={isCompareOffered
        ? compareVersionAddress(resolve("/d/[id]", { id: diagramId }), version.id)
        : undefined}
      isFromNewerApp={session.isReadOnly}
    />
    <main class="flex min-h-0 min-w-0 flex-1">
      <ReadOnlyCanvas {session} />
    </main>
  </div>
{/if}
