// The design preview's versions (VH-01, VH-02, VH-04): kept in memory with a copy of the preview's
// diagram each, starting with two so there is something to look at. Nothing is stored; a reload
// starts again.
import { currentTimeIso } from "#lib/features/diagrams/saved-time.ts";
import {
  beforeRestoringName,
  type VersionDialog,
} from "#lib/features/version-history/version-dialog.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import type { VersionInput, VersionSummary } from "#lib/storage/version-storage.ts";

import type { PreviewDiagram, PreviewDiagramCopy } from "./preview-diagram.svelte.ts";
import { shippedPreviewVersions } from "./preview-version-pages.ts";

/** A version with the diagram it copied. */
type PreviewVersion = { summary: VersionSummary; copy: PreviewDiagramCopy };

export class PreviewVersions {
  #versions = $state.raw<PreviewVersion[]>([]);
  /** Newest first. */
  versions: VersionSummary[] = $derived(this.#versions.map(({ summary }) => summary));
  openDialog = $state.raw<VersionDialog | null>(null);

  readonly #diagram: PreviewDiagram;
  readonly #now: () => string;

  constructor(diagram: PreviewDiagram, now: () => string = currentTimeIso) {
    this.#diagram = diagram;
    this.#now = now;
    const shipped = shippedPreviewVersions(now());
    const sample = diagram.copyDiagram();
    // The older one has no groups or notes yet, so restoring it shows on the canvas.
    const draft: PreviewDiagramCopy = {
      ...sample,
      tables: sample.tables.map((table) => ({ ...table, groupId: undefined })),
      groups: [],
      notes: [],
    };
    this.#versions = [
      { summary: shipped.reviewed, copy: sample },
      { summary: shipped.draft, copy: draft },
    ];
  }

  tag(input: VersionInput): void {
    const summary: VersionSummary = {
      id: crypto.randomUUID(),
      name: input.name,
      note: input.note,
      taggedAt: this.#now(),
      revision: null,
      author: null,
    };
    this.#versions = [{ summary, copy: this.#diagram.copyDiagram() }, ...this.#versions];
  }

  /** Puts a version back as one undo step, tagging the current diagram first when asked. */
  restore(version: VersionSummary, isCurrentTaggedFirst: boolean): void {
    const restored = this.#versions.find(({ summary }) => summary.id === version.id);
    if (restored === undefined) {
      return;
    }
    if (isCurrentTaggedFirst) {
      this.tag({ name: beforeRestoringName(version.name), note: "" });
    }
    this.#diagram.replaceDiagram(restored.copy, editorMessages.versionHistory.restoreStep);
  }

  remove(version: VersionSummary): void {
    this.#versions = this.#versions.filter(({ summary }) => summary.id !== version.id);
  }
}
