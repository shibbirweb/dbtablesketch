// The server dashboard's state (DM-01, DM-10): the signed-in user's diagrams from one list
// request, sorted by Last edited, Created or Name (remembered in this browser), All diagrams or
// Favorites (from the URL), and the star that flips at once and puts itself back on failure.
// Components render it; only this class talks to the server, through ServerStorage.
import { getContext, setContext } from "svelte";

import type { DashboardDiagram, ServerStorage } from "#lib/storage/server-storage.ts";
import {
  storageProblemOf,
  toStorageError,
  type StorageError,
  type StorageProblem,
} from "#lib/storage/storage-adapter.ts";
import { messages } from "#lib/i18n/en.ts";

export type DashboardSort = "edited" | "created" | "name";
export type DashboardView = "all" | "favorites";
export type DashboardStatus = "loading" | "ready" | "failed";

/** The server calls the dashboard makes; ServerStorage in the app, a fake in tests. */
export type DashboardClient = Pick<ServerStorage, "listDashboard" | "setFavorite" | "remove">;

type SortStorage = Pick<Storage, "getItem" | "setItem">;

/** Where the chosen sort is kept in this browser (DM-01.2). */
export const dashboardSortStorageKey = "dbtablesketch:dashboard-sort";

const dashboardSorts: DashboardSort[] = ["edited", "created", "name"];
const defaultSort: DashboardSort = "edited";
const viewParameter = "view";

function browserStorage(): SortStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The stored sort, or Last edited when none is stored, it is unknown or storage is blocked. */
function readStoredSort(storage: SortStorage | null): DashboardSort {
  try {
    const stored = storage?.getItem(dashboardSortStorageKey) ?? null;
    return dashboardSorts.includes(stored as DashboardSort)
      ? (stored as DashboardSort)
      : defaultSort;
  } catch {
    return defaultSort;
  }
}

function timeOf(isoTime: string): number {
  const time = Date.parse(isoTime);
  return Number.isNaN(time) ? 0 : time;
}

function compareNames(first: DashboardDiagram, second: DashboardDiagram): number {
  return first.name.localeCompare(second.name, undefined, { sensitivity: "base" });
}

/** Newest first for the two times, A to Z ignoring case for Name; ties keep a stable order. */
function compareForSort(sort: DashboardSort) {
  return (first: DashboardDiagram, second: DashboardDiagram): number => {
    const byNewestEdit = timeOf(second.editedAt) - timeOf(first.editedAt);
    if (sort === "name") {
      return compareNames(first, second) || byNewestEdit || first.id.localeCompare(second.id);
    }
    const byChosenTime =
      sort === "created" ? timeOf(second.createdAt) - timeOf(first.createdAt) : byNewestEdit;
    return byChosenTime || compareNames(first, second) || first.id.localeCompare(second.id);
  };
}

/** The diagrams one view shows, in the chosen sort (DM-01.2, DM-10.3). */
export function diagramsInView(
  diagrams: readonly DashboardDiagram[],
  view: DashboardView,
  sort: DashboardSort,
): DashboardDiagram[] {
  const inView = view === "favorites" ? diagrams.filter((diagram) => diagram.isFavorite) : diagrams;
  return [...inView].sort(compareForSort(sort));
}

/** The parts of an address the view reads: a URL, or SvelteKit's read-only `page.url`. */
export type DashboardAddress = Pick<URL, "pathname" | "hash"> & {
  readonly searchParams: Pick<URLSearchParams, "get" | "entries">;
};

/** Favorites for `?view=favorites`, All diagrams for anything else (DM-10.3). */
export function viewFromUrl(url: DashboardAddress): DashboardView {
  return url.searchParams.get(viewParameter) === "favorites" ? "favorites" : "all";
}

/**
 * The same address with the view in it, as a path for the router: `?view=favorites`, or no
 * parameter for All diagrams; other parameters and the hash stay.
 */
export function urlForView(view: DashboardView, url: DashboardAddress): string {
  const otherParameters = [...url.searchParams.entries()].filter(
    ([name]) => name !== viewParameter,
  );
  const parameters: Array<[string, string]> =
    view === "favorites" ? [...otherParameters, [viewParameter, "favorites"]] : otherParameters;
  const query = parameters
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    .join("&");
  const search = query === "" ? "" : `?${query}`;
  return `${url.pathname}${search}${url.hash}`;
}

export class DashboardState {
  readonly #client: DashboardClient;
  readonly #sortStorage: SortStorage | null;
  /** The first read of the list, shared by everyone who waits for it (`loadOnce`). */
  #firstLoad: Promise<void> | null = null;
  diagrams = $state.raw<DashboardDiagram[]>([]);
  status = $state<DashboardStatus>("loading");
  /** Why the list could not be read, when status is `failed`. */
  problem = $state<StorageProblem | null>(null);
  sort = $state<DashboardSort>(defaultSort);
  view = $state<DashboardView>("all");
  /** The diagrams the chosen view shows, in the chosen sort. */
  readonly shownDiagrams = $derived(diagramsInView(this.diagrams, this.view, this.sort));

  /** `sortStorage` is null where the browser keeps nothing; the sort then lasts for this visit. */
  constructor(client: DashboardClient, sortStorage: SortStorage | null = browserStorage()) {
    this.#client = client;
    this.#sortStorage = sortStorage;
    this.sort = readStoredSort(sortStorage);
  }

  /** Reads the list in one request (DM-01.1). */
  async load(): Promise<void> {
    try {
      this.diagrams = await this.#client.listDashboard();
      this.status = "ready";
      this.problem = null;
    } catch (error) {
      this.status = "failed";
      this.problem = storageProblemOf(error);
    }
  }

  /**
   * Reads the list unless a read already started, and resolves once it is in: the dashboard and
   * the reopening of the last diagram (PG-08.9) share one request (DM-01.1).
   */
  loadOnce(): Promise<void> {
    this.#firstLoad ??= this.load();
    return this.#firstLoad;
  }

  /** Sorts the list and remembers the sort in this browser (DM-01.2). */
  chooseSort(sort: DashboardSort): void {
    this.sort = sort;
    try {
      this.#sortStorage?.setItem(dashboardSortStorageKey, sort);
    } catch {
      // Storage can be blocked (private windows); the sort then lasts for this visit only.
    }
  }

  /** Shows All diagrams or Favorites; the page keeps the URL in step (`urlForView`). */
  chooseView(view: DashboardView): void {
    this.view = view;
  }

  /**
   * Stars or unstars a diagram at once, then tells the server (DM-10.2). On failure the star goes
   * back and the error is returned for the toast; null when the server took it.
   */
  async setFavorite(diagramId: string, isFavorite: boolean): Promise<StorageError | null> {
    const diagram = this.diagrams.find((candidate) => candidate.id === diagramId);
    if (!diagram) {
      return null;
    }
    const wasFavorite = diagram.isFavorite;
    this.#changeDiagram(diagramId, (current) => ({ ...current, isFavorite }));
    try {
      await this.#client.setFavorite(diagramId, isFavorite);
      return null;
    } catch (error) {
      this.#changeDiagram(diagramId, (current) => ({ ...current, isFavorite: wasFavorite }));
      return toStorageError(error, messages.serverStorage.unexpectedAnswer);
    }
  }

  /** Deletes a diagram on the server, then takes it off the list. Throws a StorageError. */
  async remove(diagramId: string): Promise<void> {
    await this.#client.remove(diagramId);
    this.diagrams = this.diagrams.filter((diagram) => diagram.id !== diagramId);
  }

  /** Puts a changed diagram in place of the one with its id (Edit, a new thumbnail). */
  replace(diagram: DashboardDiagram): void {
    this.#changeDiagram(diagram.id, () => diagram);
  }

  /** Adds a new diagram (Make a copy); the sort places it. */
  add(diagram: DashboardDiagram): void {
    this.diagrams = [...this.diagrams.filter((current) => current.id !== diagram.id), diagram];
  }

  #changeDiagram(diagramId: string, change: (diagram: DashboardDiagram) => DashboardDiagram): void {
    this.diagrams = this.diagrams.map((diagram) =>
      diagram.id === diagramId ? change(diagram) : diagram,
    );
  }
}

const contextKey = Symbol("dashboard-state");

export function provideDashboardState(
  client: DashboardClient,
  sortStorage?: SortStorage | null,
): DashboardState {
  return setContext(contextKey, new DashboardState(client, sortStorage));
}

export function useDashboardState(): DashboardState {
  return getContext<DashboardState>(contextKey);
}
