// Keeping the app's storage (PG-08.8): asked once per page, a refusal remembered for the list.
import { describe, expect, test } from "vitest";

import { StoragePersistence, storagePersistenceKey } from "./storage-persistence.svelte.ts";

function memoryStorage(initial: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initial));
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  };
}

/** A storage manager that answers `persist()` with `answer` and counts the calls. */
function fakeStorageManager(answer: boolean, options: { isPersisted?: boolean } = {}) {
  const calls = { persist: 0, persisted: 0 };
  return {
    calls,
    persist: async () => {
      calls.persist += 1;
      return answer;
    },
    persisted: async () => {
      calls.persisted += 1;
      return options.isPersisted ?? false;
    },
  };
}

describe("StoragePersistence", () => {
  test("PG-08.8 the first browser save asks the browser to keep the app's storage once per page", async () => {
    const storageManager = fakeStorageManager(true);
    const memory = memoryStorage();
    const persistence = new StoragePersistence({ storageManager, memory });

    await persistence.askOnce();
    await persistence.askOnce();

    expect(storageManager.calls.persist).toBe(1);
    expect(persistence.isRefused).toBe(false);
    expect(memory.entries.get(storagePersistenceKey)).toBe("granted");

    // Already kept: the browser is not asked again.
    const keptManager = fakeStorageManager(false, { isPersisted: true });
    const keptPersistence = new StoragePersistence({ storageManager: keptManager, memory });
    await keptPersistence.askOnce();
    expect(keptManager.calls.persist).toBe(0);
    expect(keptPersistence.isRefused).toBe(false);
  });

  test("PG-08.8 a refusal is remembered for the diagram list", async () => {
    const memory = memoryStorage();
    const persistence = new StoragePersistence({
      storageManager: fakeStorageManager(false),
      memory,
    });
    expect(persistence.isRefused).toBe(false);

    await persistence.askOnce();
    expect(persistence.isRefused).toBe(true);
    expect(memory.entries.get(storagePersistenceKey)).toBe("refused");

    // The next page (the diagram list) reads the refusal before anything is asked.
    const nextPage = new StoragePersistence({ storageManager: fakeStorageManager(true), memory });
    expect(nextPage.isRefused).toBe(true);

    // A failing request counts as refused; blocked storage is ignored.
    const failing = new StoragePersistence({
      storageManager: {
        persist: async () => {
          throw new Error("blocked");
        },
        persisted: async () => false,
      },
      memory: {
        getItem: () => null,
        setItem: () => {
          throw new Error("blocked");
        },
      },
    });
    await failing.askOnce();
    expect(failing.isRefused).toBe(true);
  });

  test("PG-08.8 a browser without the API counts as kept", async () => {
    const memory = memoryStorage();
    const persistence = new StoragePersistence({ storageManager: null, memory });

    await persistence.askOnce();

    expect(persistence.isRefused).toBe(false);
    expect(memory.entries.has(storagePersistenceKey)).toBe(false);
  });
});
