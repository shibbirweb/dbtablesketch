<script lang="ts">
  // The shared view in the design preview (SH-01.5), for the owner's look: the app's own page on
  // the online shop, as its owner sees it, or as a link that no longer opens anything (SH-03.7).
  // The embed (SH-03.2) is here too, for its own look and as the Embed dialog's preview, and the
  // sample's versions with a version's page (VH-06), and the docs of both (DC-06).
  import { resolve } from "$app/paths";

  import EmbedView from "#lib/features/sharing/embed-view.svelte";
  import SharedDocs from "#lib/features/sharing/shared-docs.svelte";
  import SharedVersionPage from "#lib/features/sharing/shared-version-page.svelte";
  import SharedView from "#lib/features/sharing/shared-view.svelte";
  import type { SharedVersionsSource } from "#lib/features/sharing/shared-versions.svelte.ts";
  import { sampleDiagramName } from "#lib/features/diagrams/sample-diagrams.ts";
  import type { SharedDiagramAnswer } from "#lib/server-api/sharing-client.ts";
  import { documentBytes } from "#lib/storage/diagram-document.ts";
  import type { LoadedVersion, VersionSummary } from "#lib/storage/version-storage.ts";

  import { documentFromSample } from "./preview-document.ts";
  import { previewSampleFor } from "./preview-samples.ts";
  import { loadPreviewVersion, shippedPreviewVersions } from "./preview-version-pages.ts";

  type Props = {
    view: "shared" | "not-shared" | "embed" | "version" | "docs" | "embed-docs";
    /** Which version the `version` view shows. */
    versionId?: string;
  };

  let { view, versionId = "" }: Props = $props();

  const sampleId = "online-shop";
  const identity = { id: sampleId, name: sampleDiagramName(sampleId) ?? sampleId };

  const docsAddress = resolve("/design-preview/shared-view/docs/[...tablePath]", { tablePath: "" });

  /** As the server tells it to a visitor, without the note (VH-06.2). */
  const withoutNote = (version: VersionSummary): VersionSummary => ({ ...version, note: "" });

  const versions: SharedVersionsSource = {
    list: async () => {
      const { draft, reviewed } = shippedPreviewVersions(new Date().toISOString());
      return [reviewed, draft].map(withoutNote);
    },
    read: readVersion,
    addressOf: (id) => resolve("/design-preview/shared-view/[[state]]", { state: id }),
  };

  async function readVersion(id: string): Promise<LoadedVersion | null> {
    try {
      const { summary, bytes } = loadPreviewVersion(identity, id);
      return { summary: withoutNote(summary), bytes };
    } catch {
      return null;
    }
  }

  /** The sample never changes, so every later check finds nothing new. */
  async function readSample(entityTag: string | null): Promise<SharedDiagramAnswer> {
    if (view === "not-shared") {
      return { kind: "not_shared" };
    }
    if (entityTag !== null) {
      return { kind: "unchanged" };
    }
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
{:else if view === "docs"}
  <SharedDocs
    readDiagram={readSample}
    {docsAddress}
    sharedViewAddress={resolve("/design-preview/shared-view/[[state]]", {})}
  />
{:else if view === "embed-docs"}
  <SharedDocs
    readDiagram={readSample}
    docsAddress={resolve("/design-preview/shared-view/embed/docs/[...tablePath]", {
      tablePath: "",
    })}
    sharedViewAddress={null}
    inAppDocsAddress={docsAddress}
  />
{:else if view === "version"}
  <SharedVersionPage
    readVersion={() => readVersion(versionId)}
    sharedViewAddress={resolve("/design-preview/shared-view/[[state]]", {})}
  />
{:else}
  <SharedView readDiagram={readSample} isOwnDiagram={async () => true} {versions} {docsAddress} />
{/if}
