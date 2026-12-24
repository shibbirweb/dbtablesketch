// The dashboard's state on a fake server client and an in-memory sort storage (DM-01.2, DM-10.3).
import { describe, expect, test } from "vitest";

import type { DashboardDiagram } from "#lib/storage/server-storage.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";

import {
  DashboardState,
  dashboardSortStorageKey,
  urlForView,
  viewFromUrl,
  type DashboardClient,
} from "./dashboard-state.svelte.ts";

function diagram(
  fields: Partial<DashboardDiagram> & Pick<DashboardDiagram, "id">,
): DashboardDiagram {
  return {
    name: fields.id,
    description: "",
    dialect: "postgresql",
    tableCount: 1,
    editedAt: "2026-12-10T10:00:00Z",
    createdAt: "2026-12-01T10:00:00Z",
    thumbnailRevision: null,
    isFavorite: false,
    visibility: "private",
    revision: 1,
    ...fields,
  };
}

/** Edited newest first: orders, blog, notes; created newest first: notes, orders, blog. */
const savedDiagrams = [
  diagram({
    id: "blog",
    name: "blog",
    editedAt: "2026-12-15T10:00:00Z",
    createdAt: "2026-11-01T10:00:00Z",
    isFavorite: true,
  }),
  diagram({
    id: "orders",
    name: "Orders",
    editedAt: "2026-12-16T10:00:00Z",
    createdAt: "2026-11-20T10:00:00Z",
  }),
  diagram({
    id: "notes",
    name: "archive Notes",
    editedAt: "2026-12-14T10:00:00Z",
    createdAt: "2026-12-05T10:00:00Z",
    isFavorite: true,
  }),
];

type FavoriteCall = { diagramId: string; isFavorite: boolean };

function fakeClient(options: { failFavorite?: StorageError } = {}) {
  const favoriteCalls: FavoriteCall[] = [];
  let listRequests = 0;
  const client: DashboardClient = {
    async listDashboard() {
      listRequests += 1;
      return savedDiagrams.map((saved) => ({ ...saved }));
    },
    async setFavorite(diagramId, isFavorite) {
      favoriteCalls.push({ diagramId, isFavorite });
      if (options.failFavorite) {
        throw options.failFavorite;
      }
    },
    async remove() {},
  };
  return { client, favoriteCalls, listRequestCount: () => listRequests };
}

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

const shownIds = (state: DashboardState) => state.shownDiagrams.map((shown) => shown.id);

describe("DashboardState", () => {
  test("DM-01.1 load reads the list in one request", async () => {
    const { client, listRequestCount } = fakeClient();
    const state = new DashboardState(client, memoryStorage());
    await state.load();
    expect(state.status).toBe("ready");
    expect(state.diagrams).toHaveLength(3);
    expect(listRequestCount()).toBe(1);
  });

  test("DM-01.1 loadOnce shares one list request between everyone waiting for it", async () => {
    const { client, listRequestCount } = fakeClient();
    const state = new DashboardState(client, memoryStorage());
    await Promise.all([state.loadOnce(), state.loadOnce()]);
    await state.loadOnce();
    expect(state.diagrams).toHaveLength(3);
    expect(listRequestCount()).toBe(1);
  });

  test("DM-01.2 sorts by Last edited by default, Created newest first and Name A to Z ignoring case", async () => {
    const state = new DashboardState(fakeClient().client, memoryStorage());
    await state.load();
    expect(state.sort).toBe("edited");
    expect(shownIds(state)).toEqual(["orders", "blog", "notes"]);
    state.chooseSort("created");
    expect(shownIds(state)).toEqual(["notes", "orders", "blog"]);
    state.chooseSort("name");
    // "archive Notes", "blog", "Orders": lower and upper case sort together.
    expect(shownIds(state)).toEqual(["notes", "blog", "orders"]);
  });

  test("DM-01.2 the chosen sort is stored in this browser and read back by the next dashboard", async () => {
    const storage = memoryStorage();
    const first = new DashboardState(fakeClient().client, storage);
    first.chooseSort("name");
    expect(storage.values.get(dashboardSortStorageKey)).toBe("name");

    const afterReload = new DashboardState(fakeClient().client, storage);
    await afterReload.load();
    expect(afterReload.sort).toBe("name");
    expect(shownIds(afterReload)).toEqual(["notes", "blog", "orders"]);
  });

  test("DM-01.2 an unknown stored sort reads as Last edited, and blocked storage keeps the sort for the visit", async () => {
    const unknown = new DashboardState(
      fakeClient().client,
      memoryStorage({ [dashboardSortStorageKey]: "size" }),
    );
    expect(unknown.sort).toBe("edited");

    const blockedStorage = {
      getItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
      setItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
    };
    const blocked = new DashboardState(fakeClient().client, blockedStorage);
    expect(blocked.sort).toBe("edited");
    blocked.chooseSort("created");
    expect(blocked.sort).toBe("created");
  });

  test("DM-10.3 Favorites keeps only starred diagrams, in the chosen sort", async () => {
    const state = new DashboardState(fakeClient().client, memoryStorage());
    await state.load();
    state.chooseView("favorites");
    expect(shownIds(state)).toEqual(["blog", "notes"]);
    state.chooseSort("created");
    expect(shownIds(state)).toEqual(["notes", "blog"]);
    state.chooseView("all");
    expect(shownIds(state)).toEqual(["notes", "orders", "blog"]);
  });

  test("DM-10.3 the view goes into the URL as ?view=favorites and is read back from it", () => {
    const home = new URL("https://sketch.example/");
    const favoritesPath = urlForView("favorites", home);
    expect(favoritesPath).toBe("/?view=favorites");
    expect(viewFromUrl(new URL(favoritesPath, home))).toBe("favorites");

    const allPath = urlForView("all", new URL(favoritesPath, home));
    expect(allPath).toBe("/");
    expect(viewFromUrl(new URL(allPath, home))).toBe("all");
    expect(viewFromUrl(new URL("https://sketch.example/?view=everything"))).toBe("all");
    expect(urlForView("favorites", new URL("https://sketch.example/?view=all&page=2#top"))).toBe(
      "/?page=2&view=favorites#top",
    );
  });

  test("setFavorite flips the star at once and calls the server", async () => {
    const { client, favoriteCalls } = fakeClient();
    const state = new DashboardState(client, memoryStorage());
    await state.load();
    state.chooseView("favorites");

    const pending = state.setFavorite("orders", true);
    expect(state.diagrams.find((shown) => shown.id === "orders")?.isFavorite).toBe(true);
    expect(shownIds(state)).toContain("orders");
    expect(await pending).toBeNull();
    expect(favoriteCalls).toEqual([{ diagramId: "orders", isFavorite: true }]);
  });

  test("setFavorite puts the star back and returns the error when the server refuses", async () => {
    const refusal = new StorageError("offline", "No connection.");
    const state = new DashboardState(fakeClient({ failFavorite: refusal }).client, memoryStorage());
    await state.load();

    const error = await state.setFavorite("blog", false);

    expect(error).toBe(refusal);
    expect(state.diagrams.find((shown) => shown.id === "blog")?.isFavorite).toBe(true);
  });

  test("remove, replace and add change the list the dashboard shows", async () => {
    const state = new DashboardState(fakeClient().client, memoryStorage());
    await state.load();
    await state.remove("orders");
    state.replace({ ...savedDiagrams[0]!, name: "Journal" });
    state.add(diagram({ id: "copy", name: "Copy of blog", editedAt: "2026-12-17T10:00:00Z" }));
    expect(state.shownDiagrams.map((shown) => shown.name)).toEqual([
      "Copy of blog",
      "Journal",
      "archive Notes",
    ]);
  });

  test("a list that cannot be read sets the failed status and the problem", async () => {
    const client: DashboardClient = {
      ...fakeClient().client,
      async listDashboard() {
        throw new StorageError("offline", "No connection.");
      },
    };
    const state = new DashboardState(client, memoryStorage());
    await state.load();
    expect(state.status).toBe("failed");
    expect(state.problem).toBe("offline");
  });
});
