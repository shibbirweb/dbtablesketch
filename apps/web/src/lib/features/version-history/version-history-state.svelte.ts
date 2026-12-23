// The open diagram's versions in the real editor (VH-01, VH-02, VH-04), over the build's
// VersionStorage: the History tab's list, tagging, deleting, restoring and reading one to compare. The editor loads it when versions are first needed
// (load-history-panel.ts) and closes it with itself. An answer that comes after the editor closed
// or after a newer request is dropped.
import { readDiagramFile } from "@dbtablesketch/file-format";

import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import { toStorageError } from "#lib/storage/storage-adapter.ts";
import type {
  LoadedVersion,
  VersionInput,
  VersionStorage,
  VersionSummary,
} from "#lib/storage/version-storage.ts";

import { beforeRestoringName } from "./version-dialog.ts";

type VersionHistoryOptions = {
  diagramId: string;
  /** The build's version storage, loaded on the first call. */
  openStorage: () => Promise<VersionStorage>;
  /** Saves what is unsaved before tagging (VH-01.2): null once saved, otherwise why not. */
  saveDiagram: () => Promise<string | null>;
  /** Why the diagram cannot be changed here, or null when it can. */
  readOnlyReason: () => string | null;
  /** Server mode: tagging found that the diagram was saved elsewhere (409, SV-06.10). */
  reportConflict: (error: unknown) => void;
  /**
   * Puts a version's document in the open one's place and saves it (VH-04.3). Rejects only when
   * the document was not replaced; how the save went is told by the save.
   */
  replaceDocument: (documentText: string) => Promise<void>;
  isOnServer: boolean;
};

export class VersionHistoryState {
  /** Newest first. */
  versions = $state.raw<VersionSummary[]>([]);
  /** Why the versions could not be listed, in words; null after a list that worked. */
  problem = $state<string | null>(null);
  /** The versions a restore found to be a newer app's: they cannot be restored (VH-04.4). */
  newerVersionIds = $state.raw<readonly string[]>([]);
  #hasLoaded = $state(false);

  readonly #options: VersionHistoryOptions;
  /** The newest list request; the answer of an older one is dropped. */
  #lastListRequest = 0;
  #isListing = false;
  #isClosed = false;

  constructor(options: VersionHistoryOptions) {
    this.#options = options;
  }

  /** Whether nothing is known about the versions yet: no list and no problem. */
  get isLoading(): boolean {
    return !this.#hasLoaded && this.problem === null;
  }

  /** Reads the list again, such as each time the History tab is shown. */
  async load(): Promise<void> {
    this.#lastListRequest += 1;
    const listRequest = this.#lastListRequest;
    const isDropped = () => this.#isClosed || listRequest !== this.#lastListRequest;
    this.#isListing = true;
    let versions: VersionSummary[];
    try {
      const storage = await this.#options.openStorage();
      versions = await storage.list(this.#options.diagramId);
    } catch (error) {
      if (isDropped()) {
        return;
      }
      if (toStorageError(error, "").problem !== "not_found") {
        this.#isListing = false;
        this.problem = this.#describeProblem(error);
        return;
      }
      // A diagram never saved has no versions.
      versions = [];
    }
    if (isDropped()) {
      return;
    }
    this.#isListing = false;
    this.versions = versions;
    this.problem = null;
    this.#hasLoaded = true;
  }

  /**
   * Tags the diagram, saving it first (VH-01.2). Resolves to null once tagged, otherwise to why
   * nothing was tagged.
   */
  async tag(input: VersionInput): Promise<string | null> {
    try {
      const saveProblem = this.#options.readOnlyReason() ?? (await this.#options.saveDiagram());
      if (saveProblem !== null) {
        return saveProblem;
      }
      const storage = await this.#options.openStorage();
      const version = await storage.tag(this.#options.diagramId, input);
      this.#changeList((versions) => [version, ...versions]);
      return null;
    } catch (error) {
      if (toStorageError(error, "").problem === "conflict" && !this.#isClosed) {
        this.#options.reportConflict(error);
      }
      return this.#describeProblem(error);
    }
  }

  /** Deletes a version (VH-02.3). Resolves to null once it is gone, otherwise to why it is not. */
  async remove(version: VersionSummary): Promise<string | null> {
    const readOnlyReason = this.#options.readOnlyReason();
    if (readOnlyReason !== null) {
      return readOnlyReason;
    }
    try {
      const storage = await this.#options.openStorage();
      await storage.remove(this.#options.diagramId, version.id);
    } catch (error) {
      // One already deleted, such as in another browser, is gone as asked.
      if (toStorageError(error, "").problem !== "not_found") {
        return this.#describeProblem(error);
      }
    }
    this.#changeList((versions) => versions.filter(({ id }) => id !== version.id));
    return null;
  }

  /**
   * One version by its id, asked from the storage itself: the list may still be on its way. Null
   * when it is not there, and in words why it could not be read.
   */
  async find(versionId: string): Promise<VersionSummary | string | null> {
    try {
      const storage = await this.#options.openStorage();
      return (await storage.load(this.#options.diagramId, versionId)).summary;
    } catch (error) {
      return toStorageError(error, "").problem === "not_found"
        ? null
        : this.#describeProblem(error);
    }
  }

  /**
   * Restores a version (VH-04). It is read first, and the diagram is tagged before it is replaced,
   * so whatever goes wrong on the way leaves the diagram as it was. Resolves to null once the
   * version is open, otherwise to why it is not.
   */
  async restore(version: VersionSummary, isCurrentTaggedFirst: boolean): Promise<string | null> {
    const readOnlyReason = this.#options.readOnlyReason();
    if (readOnlyReason !== null) {
      return readOnlyReason;
    }
    const labels = editorMessages.versionHistory;
    const loaded = await this.#readVersion(version.id);
    if (typeof loaded === "string") {
      return loaded;
    }
    const { bytes } = loaded;
    const read = readDiagramFile(bytes);
    if (read.ok ? read.readOnly : read.problem.code === "unreadable_newer_version") {
      this.newerVersionIds = [...this.newerVersionIds, version.id];
      return labels.newerVersion;
    }
    if (!read.ok) {
      return read.problem.message;
    }
    if (isCurrentTaggedFirst) {
      const tagProblem = await this.tag({ name: beforeRestoringName(version.name), note: "" });
      if (tagProblem !== null) {
        return tagProblem;
      }
    }
    // Another tab may have taken over the editing meanwhile.
    const laterReadOnlyReason = this.#options.readOnlyReason();
    if (laterReadOnlyReason !== null) {
      return laterReadOnlyReason;
    }
    try {
      await this.#options.replaceDocument(new TextDecoder().decode(bytes));
      return null;
    } catch (error) {
      // The core's refusals are sentences for the user.
      return error instanceof Error && error.message !== ""
        ? error.message
        : labels.storageProblems.failed;
    }
  }

  /**
   * One version to compare with the open diagram (VH-05.2), or in words why it cannot be: it is
   * gone, or its document cannot be read.
   */
  async readForComparison(versionId: string): Promise<LoadedVersion | string> {
    const loaded = await this.#readVersion(versionId);
    if (typeof loaded === "string") {
      return loaded;
    }
    const read = readDiagramFile(loaded.bytes);
    return read.ok ? loaded : read.problem.message;
  }

  /** A version with its document, or in words why there is none; one that is gone leaves the list. */
  async #readVersion(versionId: string): Promise<LoadedVersion | string> {
    try {
      const storage = await this.#options.openStorage();
      return await storage.load(this.#options.diagramId, versionId);
    } catch (error) {
      if (toStorageError(error, "").problem !== "not_found") {
        return this.#describeProblem(error);
      }
      void this.load();
      return editorMessages.versionHistory.versionGone;
    }
  }

  /** The editor closed: answers still on their way are dropped. */
  close(): void {
    this.#isClosed = true;
  }

  /** Changes the list at once; a list on its way may miss the change, so it is asked again. */
  #changeList(change: (versions: VersionSummary[]) => VersionSummary[]): void {
    if (this.#isClosed) {
      return;
    }
    if (this.#hasLoaded) {
      this.versions = change(this.versions);
    }
    if (this.#isListing) {
      void this.load();
    }
  }

  #describeProblem(error: unknown): string {
    const labels = editorMessages.versionHistory.storageProblems;
    const { problem, message } = toStorageError(error, "");
    if (problem === "conflict") {
      return messages.storageProblems.conflict;
    }
    if (problem === "failed" || problem === "exists") {
      // The server's messages are sentences for the user; a browser's are not.
      return this.#options.isOnServer && message !== "" ? message : labels.failed;
    }
    return labels[problem];
  }
}
