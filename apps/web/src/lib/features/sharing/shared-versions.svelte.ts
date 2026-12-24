// The versions of a shared diagram as a visitor sees them (VH-06.1): the list, read each time History
// is opened, and a version's document for its page and for Compare with current (VH-06.3).
import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
import type { LoadedVersion, VersionSummary } from "#lib/storage/version-storage.ts";

/** Where the versions come from: the server, or the design preview's sample. */
export type SharedVersionsSource = {
  /** Newest first; null when the diagram is not shared. */
  list: () => Promise<VersionSummary[] | null>;
  /** Null when there is no such version or the diagram is not shared. */
  read: (versionId: string) => Promise<LoadedVersion | null>;
  /** The version's own page. */
  addressOf: (versionId: string) => string;
};

export class SharedVersions {
  versions = $state.raw<VersionSummary[]>([]);
  isLoading = $state(false);
  /** Why the list could not be read, in words; the versions read before stay. */
  problem = $state<string | null>(null);

  readonly source: SharedVersionsSource;
  #lastRequest = 0;

  constructor(source: SharedVersionsSource) {
    this.source = source;
  }

  /** Reads the list again; of two readings at once the later one counts. */
  async load(): Promise<void> {
    this.#lastRequest += 1;
    const request = this.#lastRequest;
    this.isLoading = true;
    let versions: VersionSummary[] | null = null;
    let problem: string | null;
    try {
      versions = await this.source.list();
      problem = versions === null ? sharingMessages.notShared : null;
    } catch (error) {
      problem = (error as Error).message;
    }
    if (request === this.#lastRequest) {
      this.versions = versions ?? this.versions;
      this.problem = problem;
      this.isLoading = false;
    }
  }
}
