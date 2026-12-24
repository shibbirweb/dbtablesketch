<script lang="ts">
  // The shared view in the design preview (SH-01.5), for the owner's look: the app's own page on
  // the online shop, as its owner sees it, or as a link that no longer opens anything (SH-03.7).
  // The embed (SH-03.2) is here too, for its own look and as the Embed dialog's preview.
  import { resolve } from "$app/paths";

  import EmbedView from "#lib/features/sharing/embed-view.svelte";
  import SharedView from "#lib/features/sharing/shared-view.svelte";
  import { sampleDiagramName } from "#lib/features/diagrams/sample-diagrams.ts";
  import type { SharedDiagramAnswer } from "#lib/server-api/sharing-client.ts";
  import { documentBytes } from "#lib/storage/diagram-document.ts";

  import { documentFromSample } from "./preview-document.ts";
  import { previewSampleFor } from "./preview-samples.ts";

  let { view }: { view: "shared" | "not-shared" | "embed" } = $props();

  const sampleId = "online-shop";

  /** The sample never changes, so every later check finds nothing new. */
  async function readSample(entityTag: string | null): Promise<SharedDiagramAnswer> {
    if (view === "not-shared") {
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

{#if view === "embed"}
  <EmbedView
    readDiagram={readSample}
    sharedViewAddress={resolve("/design-preview/shared-view/[[state]]", {})}
  />
{:else}
  <SharedView readDiagram={readSample} isOwnDiagram={async () => true} />
{/if}
