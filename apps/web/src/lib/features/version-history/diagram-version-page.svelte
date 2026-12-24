<script lang="ts">
  // A tagged version, read-only (VH-03; 11-ui-architecture.md, Routes), from the build's version
  // storage. A sample diagram's versions are the design preview's, which are never stored (D6 of
  // the version history plan); a build without the preview (vite.config.ts) has none.
  import { page } from "$app/state";

  import {
    loadPreviewVersionPages,
    sampleDiagramName,
  } from "#lib/features/diagrams/sample-diagrams.ts";
  import EditorStatePage from "#lib/features/shell/editor-state-page.svelte";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { storageProblemOf } from "#lib/storage/storage-adapter.ts";
  import { useAppStorage, useDiagramPlace } from "#lib/storage/storage-context.ts";
  import type { LoadedVersion } from "#lib/storage/version-storage.ts";

  import { compareVersionAddress, restoreVersionAddress } from "./version-addresses.ts";
  import VersionPage from "./version-page.svelte";

  const labels = editorMessages.versionHistory;
  const storage = useAppStorage();
  const place = useDiagramPlace();
  const diagramId = $derived(page.params.id ?? "");
  const versionId = $derived(page.params.versionId ?? "");

  async function loadVersion(diagramId: string, versionId: string): Promise<LoadedVersion> {
    const sampleName = sampleDiagramName(diagramId);
    if (sampleName !== undefined && loadPreviewVersionPages !== undefined) {
      const { loadPreviewVersion } = await loadPreviewVersionPages();
      return loadPreviewVersion({ id: diagramId, name: sampleName }, versionId);
    }
    const versions = await storage.versions();
    return versions.load(diagramId, versionId);
  }

  function describeProblem(error: Error): { title: string; text: string } {
    if (storageProblemOf(error) !== "not_found") {
      return { title: labels.versionNotOpenedTitle, text: error.message };
    }
    return place.kind === "server"
      ? { title: labels.versionNotFoundOnServerTitle, text: labels.versionNotFoundOnServerText }
      : { title: labels.versionNotFoundTitle, text: labels.versionNotFoundText };
  }
</script>

{#key `${diagramId}/${versionId}`}
  <VersionPage
    loadVersion={() => loadVersion(diagramId, versionId)}
    restoreAddressOf={(id) => restoreVersionAddress(place.diagramPath(diagramId), id)}
    compareAddressOf={(id) => compareVersionAddress(place.diagramPath(diagramId), id)}
    titleBefore={messages.editorTitle(diagramId)}
  >
    {#snippet unopened(error)}
      <EditorStatePage problem={error === null ? null : describeProblem(error)} />
    {/snippet}
  </VersionPage>
{/key}
