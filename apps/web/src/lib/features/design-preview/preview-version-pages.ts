// The versions the design preview starts with, and the document their pages show (D6 of the
// version history plan): the sample as it ships. The preview stores nothing, so a version tagged
// in it is known only to its own tab and has no page.
import { timeIsoBefore } from "#lib/features/diagrams/saved-time.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";
import type { LoadedVersion, VersionSummary } from "#lib/storage/version-storage.ts";

import { documentFromSample, type DiagramIdentity } from "./preview-document.ts";
import { previewSampleFor } from "./preview-samples.ts";

const dayMilliseconds = 24 * 60 * 60 * 1000;

/** The versions every sample starts with; their ids are fixed, so their pages have an address. */
export function shippedPreviewVersions(now: string): {
  draft: VersionSummary;
  reviewed: VersionSummary;
} {
  const labels = editorMessages.versionHistory.previewVersions;
  return {
    draft: {
      ...labels.draft,
      id: "first-draft",
      taggedAt: timeIsoBefore(now, 9 * dayMilliseconds),
      revision: null,
      author: null,
    },
    reviewed: {
      ...labels.reviewed,
      id: "reviewed-with-the-team",
      taggedAt: timeIsoBefore(now, 2 * dayMilliseconds),
      revision: null,
      author: null,
    },
  };
}

/** What a version's page loads for a sample diagram, in place of the version storage. */
export function loadPreviewVersion(
  diagram: DiagramIdentity,
  versionId: string,
  now: string = new Date().toISOString(),
): LoadedVersion {
  const summary = Object.values(shippedPreviewVersions(now)).find(({ id }) => id === versionId);
  if (summary === undefined) {
    throw new StorageError("not_found", `The design preview has no version ${versionId}.`);
  }
  const document = documentFromSample(previewSampleFor(diagram.id), diagram);
  const bytes = new TextEncoder().encode(JSON.stringify(document)).buffer as ArrayBuffer;
  return { summary, bytes };
}
