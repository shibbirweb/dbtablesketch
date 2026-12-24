<script lang="ts">
  // The shared view in the design preview (SH-01.5), for the owner's look: the app's own page on
  // the online shop, as its owner sees it, or as a link that no longer opens anything (SH-03.7).
  import SharedView from "#lib/features/sharing/shared-view.svelte";
  import { sampleDiagramName } from "#lib/features/diagrams/sample-diagrams.ts";
  import type { SharedDiagramAnswer } from "#lib/server-api/sharing-client.ts";
  import { documentBytes } from "#lib/storage/diagram-document.ts";

  import { documentFromSample } from "./preview-document.ts";
  import { previewSampleFor } from "./preview-samples.ts";

  let { isShared }: { isShared: boolean } = $props();

  const sampleId = "online-shop";

  /** The sample never changes, so every later check finds nothing new. */
  async function readSample(entityTag: string | null): Promise<SharedDiagramAnswer> {
    if (!isShared) {
      return { kind: "not_shared" };
    }
    if (entityTag !== null) {
      return { kind: "unchanged" };
    }
    const identity = { id: sampleId, name: sampleDiagramName(sampleId) ?? sampleId };
    const sampleDocument = documentFromSample(previewSampleFor(sampleId), identity);
    return {
      kind: "diagram",
      entityTag: "sample",
      diagramId: sampleId,
      bytes: documentBytes(sampleDocument),
    };
  }
</script>

<SharedView readDiagram={readSample} isOwnDiagram={async () => true} />
