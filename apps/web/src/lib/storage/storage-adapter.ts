// The storage port (docs/plans/09-core-interface.md, Persistence; 10-architecture.md, Frontend
// patterns). The core produces and accepts the bytes of a `.dbts.json` file; an adapter keeps
// them. Static mode uses BrowserStorage (IndexedDB) and FileStorage (files on disk); server mode
// adds ServerStorage (Phase 1b). Version history (listVersions, saveVersion, loadVersion) joins
// the port with VH-01.

import type { Dialect } from "@dbtablesketch/core-protocol";

/** What the diagram list shows about a saved diagram, kept next to its bytes. */
export type DiagramSummary = {
  id: string;
  name: string;
  dialect: Dialect;
  tableCount: number;
  /** When the diagram was last saved, as an ISO 8601 date and time. */
  savedAt: string;
  /** Set while Download is the diagram's save place (D4); Save downloads this file again. */
  downloadFileName?: string | null;
};

export interface StorageAdapter {
  /** Every saved diagram, the most recently saved first. */
  list(): Promise<DiagramSummary[]>;
  /** The bytes of a saved diagram; fails with the `not_found` problem when there is none. */
  load(diagramId: string): Promise<ArrayBuffer>;
  /** Writes the bytes and summary of a diagram, replacing what was saved before. */
  save(diagramId: string, bytes: ArrayBuffer, summary: DiagramSummary): Promise<void>;
  /** Gives a saved diagram a new name, in its summary and in the document. */
  rename(diagramId: string, diagramName: string): Promise<DiagramSummary>;
  /** Deletes a saved diagram, its recovery draft and its file link. */
  remove(diagramId: string): Promise<void>;
}

/**
 * Why storage failed:
 * - `full`: the browser has no room left for this site (the quota is used up)
 * - `blocked`: the browser does not let this site store anything (private windows in some
 *   browsers, storage turned off in the settings, or a sandboxed page)
 * - `not_found`: the diagram is not saved in this browser
 * - `failed`: anything else
 */
export type StorageProblem = "full" | "blocked" | "not_found" | "failed";

export class StorageError extends Error {
  readonly problem: StorageProblem;

  constructor(problem: StorageProblem, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "StorageError";
    this.problem = problem;
  }
}

const fullStorageErrorNames = new Set([
  "QuotaExceededError",
  // Older Firefox versions name the quota error this way.
  "NS_ERROR_DOM_QUOTA_REACHED",
]);

const blockedStorageErrorNames = new Set([
  "SecurityError",
  // Firefox private windows (before version 115) refuse IndexedDB with this error.
  "InvalidStateError",
]);

function errorName(error: unknown): string | undefined {
  if (error !== null && typeof error === "object" && "name" in error) {
    const { name } = error as { name: unknown };
    return typeof name === "string" ? name : undefined;
  }
  return undefined;
}

/** The storage problem an error from the browser's storage stands for. */
export function storageProblemOf(error: unknown): StorageProblem {
  if (error instanceof StorageError) {
    return error.problem;
  }
  const name = errorName(error);
  if (name !== undefined && fullStorageErrorNames.has(name)) {
    return "full";
  }
  if (name !== undefined && blockedStorageErrorNames.has(name)) {
    return "blocked";
  }
  return "failed";
}

/** Wraps any error from the browser's storage in a StorageError with its problem. */
export function toStorageError(error: unknown, fallbackMessage: string): StorageError {
  if (error instanceof StorageError) {
    return error;
  }
  const message = error instanceof Error && error.message ? error.message : fallbackMessage;
  return new StorageError(storageProblemOf(error), message, { cause: error });
}
