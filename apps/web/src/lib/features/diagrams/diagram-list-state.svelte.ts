// The diagram list's state (PG-08.2): every diagram saved in this browser, the most recently
// saved first, with rename and delete. Components render it; only this class talks to storage.
import { getContext, setContext } from "svelte";

import { compareBySavedTime } from "#lib/storage/browser-storage.ts";
import {
  storageProblemOf,
  type DiagramSummary,
  type StorageAdapter,
  type StorageProblem,
} from "#lib/storage/storage-adapter.ts";

export type DiagramListStatus = "loading" | "ready" | "failed";

export class DiagramListState {
  readonly #storage: StorageAdapter;
  diagrams = $state.raw<DiagramSummary[]>([]);
  status = $state<DiagramListStatus>("loading");
  /** Why the list could not be read, when status is `failed`. */
  problem = $state<StorageProblem | null>(null);

  constructor(storage: StorageAdapter) {
    this.#storage = storage;
  }

  async load(): Promise<void> {
    try {
      this.diagrams = await this.#storage.list();
      this.status = "ready";
      this.problem = null;
    } catch (error) {
      this.status = "failed";
      this.problem = storageProblemOf(error);
    }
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
  }
}

const contextKey = Symbol("diagram-list-state");

export function provideDiagramListState(storage: StorageAdapter): DiagramListState {
  return setContext(contextKey, new DiagramListState(storage));
}

export function useDiagramListState(): DiagramListState {
  return getContext<DiagramListState>(contextKey);
}
