// The diagram list's state (PG-08.2): every diagram saved in this browser, the most recently
// saved first, with rename and delete, and each linked diagram's folder and file (PG-09.8).
// Components render it; only this class talks to storage.
import { getContext, setContext } from "svelte";
import { SvelteMap } from "svelte/reactivity";

import type { LinkedFile } from "./save-places.ts";

import { compareBySavedTime } from "#lib/storage/browser-storage.ts";
import type { FileLinks } from "#lib/storage/file-links.ts";
import {
  storageProblemOf,
  type DiagramSummary,
  type StorageAdapter,
  type StorageProblem,
} from "#lib/storage/storage-adapter.ts";

export type DiagramListStatus = "loading" | "ready" | "failed";

export class DiagramListState {
  readonly #storage: StorageAdapter;
  readonly #fileLinks: FileLinks | null;
  diagrams = $state.raw<DiagramSummary[]>([]);
  /** Each linked diagram's folder and file name by diagram id (PG-09.8). */
  readonly linkedFilePaths = new SvelteMap<string, LinkedFile>();
  status = $state<DiagramListStatus>("loading");
  /** Why the list could not be read, when status is `failed`. */
  problem = $state<StorageProblem | null>(null);

  /** `fileLinks` is null where the browser keeps no linked files. */
  constructor(storage: StorageAdapter, fileLinks: FileLinks | null = null) {
    this.#storage = storage;
    this.#fileLinks = fileLinks;
  }

  async load(): Promise<void> {
    try {
      this.diagrams = await this.#storage.list();
      this.status = "ready";
      this.problem = null;
    } catch (error) {
      this.status = "failed";
      this.problem = storageProblemOf(error);
      return;
    }
    await this.#loadLinkedFilePaths();
  }

  /** Renames a diagram; a name of only spaces keeps the old name. Throws a StorageError. */
  async rename(diagramId: string, diagramName: string): Promise<void> {
    const trimmedName = diagramName.trim();
    if (trimmedName === "") {
      return;
    }
    const renamed = await this.#storage.rename(diagramId, trimmedName);
    this.diagrams = this.diagrams
      .map((diagram) => (diagram.id === diagramId ? renamed : diagram))
      .sort(compareBySavedTime);
  }

  /** Deletes a diagram from this browser. Throws a StorageError. */
  async remove(diagramId: string): Promise<void> {
    await this.#storage.remove(diagramId);
    this.diagrams = this.diagrams.filter((diagram) => diagram.id !== diagramId);
    // Storage removed the link with the diagram; the file stays on disk.
    this.linkedFilePaths.delete(diagramId);
  }

  /** A link that cannot be read only hides the file names; the list still shows. */
  async #loadLinkedFilePaths(): Promise<void> {
    if (!this.#fileLinks) {
      return;
    }
    this.linkedFilePaths.clear();
    try {
      for (const link of await this.#fileLinks.list()) {
        this.linkedFilePaths.set(link.diagramId, {
          folderName: link.folderHandle?.name ?? null,
          fileName: link.fileName,
        });
      }
    } catch {
      // Left empty: the list shows without file names.
    }
  }
}

const contextKey = Symbol("diagram-list-state");

export function provideDiagramListState(
  storage: StorageAdapter,
  fileLinks: FileLinks | null = null,
): DiagramListState {
  return setContext(contextKey, new DiagramListState(storage, fileLinks));
}

export function useDiagramListState(): DiagramListState {
  return getContext<DiagramListState>(contextKey);
}
