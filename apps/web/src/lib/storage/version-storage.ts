// The port for tagged versions (VH-01 to VH-03; docs/plans/09-core-interface.md, Persistence): a
// version is a named copy of a saved diagram that stays until the user deletes it. Static mode
// uses BrowserVersions (IndexedDB), server mode ServerVersions (`/api/diagrams/{id}/versions`).
//
// Nothing on the first page needs versions: `AppStorage.versions()` loads the adapter with
// `import()` (load-version-storage.ts), so do not import one from storage-context.ts or a page.

/** What the list shows about a version, without its document. */
export type VersionSummary = {
  id: string;
  name: string;
  /** Empty when the version has none. */
  note: string;
  /** When the version was tagged, as an ISO 8601 date and time. */
  taggedAt: string;
  /** The diagram's revision the version is a copy of; null in the browser, which has none. */
  revision: number | null;
  /** The author's name; null in the browser, and when the author's account is gone. */
  author: string | null;
};

/** What the user gives to tag a version. */
export type VersionInput = { name: string; note: string };

/** A version with the bytes of its document, in the file format's layout. */
export type LoadedVersion = { summary: VersionSummary; bytes: ArrayBuffer };

/**
 * Failures reject with a `StorageError`: `not_found` for a diagram that is not saved or a version
 * the diagram does not have, `failed` for a name or note that breaks its rule (versionProblems).
 */
export interface VersionStorage {
  /**
   * Copies the saved diagram as a version, inside the storage. In server mode a diagram saved
   * elsewhere since this tab last loaded or saved it is the `conflict` problem.
   */
  tag(diagramId: string, version: VersionInput): Promise<VersionSummary>;
  /** The diagram's versions, newest first. */
  list(diagramId: string): Promise<VersionSummary[]>;
  load(diagramId: string, versionId: string): Promise<LoadedVersion>;
  /** Deletes one version; the diagram and its other versions stay. */
  remove(diagramId: string, versionId: string): Promise<void>;
}

/** The most characters a version's name may have, after trimming (VH-01.1). */
export const versionNameMaxCharacters = 100;
/** The most characters a version's note may have (VH-01.1). */
export const versionNoteMaxCharacters = 2000;

/** The codes the server's `invalid_version` answer uses for the same rules. */
export type VersionProblem = "name_required" | "name_too_long" | "note_too_long";

/** The rules a name and note break, none when the version can be tagged (VH-01.1). */
export function versionProblems({ name, note }: VersionInput): VersionProblem[] {
  const problems: VersionProblem[] = [];
  const nameCharacters = countCharacters(name.trim());
  if (nameCharacters === 0) {
    problems.push("name_required");
  }
  if (nameCharacters > versionNameMaxCharacters) {
    problems.push("name_too_long");
  }
  if (countCharacters(note) > versionNoteMaxCharacters) {
    problems.push("note_too_long");
  }
  return problems;
}

/** Counts Unicode code points, as the server does, so an emoji is not two characters. */
function countCharacters(text: string): number {
  return [...text].length;
}
