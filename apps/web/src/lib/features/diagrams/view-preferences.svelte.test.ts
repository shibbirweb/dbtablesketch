// Optimized view, remembered in this browser and off by default (CV-25.1).
import { describe, expect, test } from "vitest";

import { ViewPreferences, viewPreferencesStorageKey } from "./view-preferences.svelte.ts";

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

describe("view preferences", () => {
  test("CV-25.1 Optimized view is off by default", () => {
    expect(new ViewPreferences(memoryStorage()).isOptimizedViewOn).toBe(false);
    expect(new ViewPreferences(null).isOptimizedViewOn).toBe(false);
  });

  test("CV-25.1 Optimized view is remembered in this browser", () => {
    const storage = memoryStorage();
    const preferences = new ViewPreferences(storage);
    preferences.setOptimizedView(true);
    expect(preferences.isOptimizedViewOn).toBe(true);
    expect(JSON.parse(storage.entries.get(viewPreferencesStorageKey)!)).toEqual({
      isOptimizedViewOn: true,
    });
    expect(new ViewPreferences(storage).isOptimizedViewOn).toBe(true);

    preferences.setOptimizedView(false);
    expect(new ViewPreferences(storage).isOptimizedViewOn).toBe(false);
  });

  test("CV-25.1 a broken stored value reads as off", () => {
    for (const storedText of ["not json", "null", "[]", '{"isOptimizedViewOn":"yes"}']) {
      const storage = memoryStorage({ [viewPreferencesStorageKey]: storedText });
      expect(new ViewPreferences(storage).isOptimizedViewOn, storedText).toBe(false);
    }
  });

  test("CV-25.1 a storage that throws keeps the default and the switch still works", () => {
    const failingStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    const preferences = new ViewPreferences(failingStorage);
    expect(preferences.isOptimizedViewOn).toBe(false);
    preferences.setOptimizedView(true);
    expect(preferences.isOptimizedViewOn).toBe(true);
  });
});
