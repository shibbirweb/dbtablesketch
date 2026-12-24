// Server mode's Import SQL start (DM-07.3, DM-07.5): the launchpad creates the empty diagram on
// the server, then the editor page opens with the Import dialog, empty or with the dropped SQL file
// waiting in it. The start page leaves the import here for the editor page, as `OpenedFileHandOff`
// does for an opened file. A reload finds nothing waiting, so it opens the diagram alone.
import { getContext, setContext } from "svelte";

import type { OpenedFile } from "#lib/storage/file-storage.ts";

/**
 * An Import dialog the editor opens first; `file` is null to open it empty, or on the GitHub
 * repository of a link that has several schema files to pick from (PG-04.2).
 */
export type PendingImport = { file: OpenedFile | null; githubAddress?: string };

/** Imports waiting for the editor page of their diagram, by diagram id. */
export class PendingImportHandOff {
  readonly #imports = new Map<string, PendingImport>();

  put(diagramId: string, pending: PendingImport): void {
    this.#imports.set(diagramId, pending);
  }

  /** The import waiting for the diagram, once; null when there is none. */
  take(diagramId: string): PendingImport | null {
    const pending = this.#imports.get(diagramId) ?? null;
    this.#imports.delete(diagramId);
    return pending;
  }
}

const contextKey = Symbol("pending-import-hand-off");

export function providePendingImportHandOff(): PendingImportHandOff {
  return setContext(contextKey, new PendingImportHandOff());
}

export function usePendingImportHandOff(): PendingImportHandOff {
  return getContext<PendingImportHandOff>(contextKey);
}
