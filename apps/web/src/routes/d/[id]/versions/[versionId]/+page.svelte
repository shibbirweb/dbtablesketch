<script lang="ts">
  // A tagged version, read-only (VH-03; 11-ui-architecture.md, Routes), from the build's version
  // storage. A sample diagram's versions are the design preview's, which are never stored (D6 of
  // the version history plan); a build without the preview (vite.config.ts) has none.
  import { page } from "$app/state";

  import {
    loadPreviewVersionPages,
    sampleDiagramName,
  } from "#lib/features/diagrams/sample-diagrams.ts";
  import VersionPage from "#lib/features/version-history/version-page.svelte";
  import { useAppStorage } from "#lib/storage/storage-context.ts";
  import type { LoadedVersion } from "#lib/storage/version-storage.ts";

  const storage = useAppStorage();
  const diagramId = $derived(page.params.id ?? "");
  const versionId = $derived(page.params.versionId ?? "");

  /** Only the design preview has compare mode for now (part 2 of the compare versions plan). */
  const isCompareOffered = $derived(
    loadPreviewVersionPages !== undefined && sampleDiagramName(diagramId) !== undefined,
  );

  async function loadVersion(diagramId: string, versionId: string): Promise<LoadedVersion> {
    const sampleName = sampleDiagramName(diagramId);
    if (sampleName !== undefined && loadPreviewVersionPages !== undefined) {
      const { loadPreviewVersion } = await loadPreviewVersionPages();
      return loadPreviewVersion({ id: diagramId, name: sampleName }, versionId);
    }
    const versions = await storage.versions();
    return versions.load(diagramId, versionId);
  }
</script>

{#key `${diagramId}/${versionId}`}
  <VersionPage {diagramId} {versionId} {loadVersion} {isCompareOffered} />
{/key}
