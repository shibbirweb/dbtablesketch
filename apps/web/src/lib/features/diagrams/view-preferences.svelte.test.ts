// Optimized view, off by default (CV-25.1), and the code editor's side in Split, left by default
// (CM-01.5), both remembered in this browser.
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
      codeEditorSide: "left",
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

  test("CM-01.5 the code editor is left until Right is chosen, which is remembered", () => {
    const storage = memoryStorage();
    const preferences = new ViewPreferences(storage);
    expect(preferences.codeEditorSide).toBe("left");
    preferences.setCodeEditorSide("right");
    expect(preferences.codeEditorSide).toBe("right");
    expect(new ViewPreferences(storage).codeEditorSide).toBe("right");
    preferences.setCodeEditorSide("left");
    expect(new ViewPreferences(storage).codeEditorSide).toBe("left");
  });

  test("CM-01.5 changing one view preference keeps the other, one of another tab too", () => {
    const storage = memoryStorage();
    const thisTab = new ViewPreferences(storage);
    const otherTab = new ViewPreferences(storage);
    otherTab.setCodeEditorSide("right");
    thisTab.setOptimizedView(true);
    const reloaded = new ViewPreferences(storage);
    expect(reloaded.codeEditorSide).toBe("right");
    expect(reloaded.isOptimizedViewOn).toBe(true);
    reloaded.setCodeEditorSide("left");
    expect(new ViewPreferences(storage).isOptimizedViewOn).toBe(true);
  });

  test("CM-01.5 anything else that is stored reads as left", () => {
    for (const storedText of [
      "not json",
      "null",
      '{"isOptimizedViewOn":true}',
      '{"codeEditorSide":"top"}',
      '{"codeEditorSide":true}',
    ]) {
      const storage = memoryStorage({ [viewPreferencesStorageKey]: storedText });
      expect(new ViewPreferences(storage).codeEditorSide, storedText).toBe("left");
    }
  });
});
