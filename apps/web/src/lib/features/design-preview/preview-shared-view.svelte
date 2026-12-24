<script lang="ts">
  // The shared view in the design preview (SH-01.5), for the owner's look: the app's own page on
  // the online shop, as its owner sees it, or as a link that no longer opens anything (SH-03.7).
  // The embed (SH-03.2) is here too, for its own look and as the Embed dialog's preview, and the
  // sample's versions with a version's page (VH-06), and the docs of both (DC-06). So is a playground
  // snapshot's page (PG-07.5), whose Open a copy opens the sample as a new diagram, and an expired
  // one's (PG-05.3).
  import { resolve } from "$app/paths";

  import { useOpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
  import EmbedView from "#lib/features/sharing/embed-view.svelte";
  import { openCopyIn } from "#lib/features/sharing/open-snapshot-copy.ts";
  import SharedDocs from "#lib/features/sharing/shared-docs.svelte";
  import SharedVersionPage from "#lib/features/sharing/shared-version-page.svelte";
  import SharedView from "#lib/features/sharing/shared-view.svelte";
  import type { SharedVersionsSource } from "#lib/features/sharing/shared-versions.svelte.ts";
  import SnapshotView from "#lib/features/sharing/snapshot-view.svelte";
  import { sampleDiagramName } from "#lib/features/diagrams/sample-diagrams.ts";
  import type { SharedDiagramAnswer } from "#lib/server-api/sharing-client.ts";
  import type { SnapshotAnswer } from "#lib/server-api/snapshot-client.ts";
  import { documentBytes } from "#lib/storage/diagram-document.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";
  import type { LoadedVersion, VersionSummary } from "#lib/storage/version-storage.ts";

  import { documentFromSample } from "./preview-document.ts";
  import { previewSampleFor } from "./preview-samples.ts";
  import { loadPreviewVersion, shippedPreviewVersions } from "./preview-version-pages.ts";

  type Props = {
    view:
      | "shared"
      | "not-shared"
      | "embed"
      | "version"
      | "docs"
      | "embed-docs"
      | "snapshot"
      | "snapshot-expired";
    /** Which version the `version` view shows. */
    versionId?: string;
  };

  let { view, versionId = "" }: Props = $props();

  const place = useDiagramPlace();
  const handOff = useOpenedFileHandOff();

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

  const sampleBytes = () => documentBytes(documentFromSample(previewSampleFor(sampleId), identity));

  async function readSnapshot(): Promise<SnapshotAnswer> {
    if (view === "snapshot-expired") {
      return { kind: "expired" };
    }
    return {
      kind: "snapshot",
      createdAt: new Date().toISOString(),
      diagramId: sampleId,
      bytes: sampleBytes(),
    };
  }

  /** The sample never changes, so every later check finds nothing new. */
  async function readSample(entityTag: string | null): Promise<SharedDiagramAnswer> {
    if (view === "not-shared") {
      return { kind: "not_shared" };
    }
    if (entityTag !== null) {
      return { kind: "unchanged" };
    }
    return {
      kind: "diagram",
      entityTag: "sample",
      diagramId: sampleId,
      bytes: sampleBytes(),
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
{:else if view === "snapshot" || view === "snapshot-expired"}
  <SnapshotView {readSnapshot} openCopy={(document) => openCopyIn(place, handOff, document)} />
{:else}
  <SharedView readDiagram={readSample} isOwnDiagram={async () => true} {versions} {docsAddress} />
{/if}
