// Where new diagrams are saved, the first-visit question, autosave and the place Save as used
// last, remembered in this browser (PG-11.2, PG-11.4, PG-17.2).
import { describe, expect, test } from "vitest";

import {
  newDiagramPlaceChoices,
  SavingPreferences,
  savingPreferencesStorageKey,
} from "./saving-preferences.svelte.ts";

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

describe("saving preferences", () => {
  test("PG-11.4 the question shows until a place is chosen or it is turned off", () => {
    const fresh = new SavingPreferences(memoryStorage());
    expect(fresh.shouldAskOnFirstVisit).toBe(true);

    fresh.answerFirstVisit({ place: "browser", isQuestionOff: false });
    expect(fresh.newDiagramPlace).toBe("browser");
    expect(fresh.shouldAskOnFirstVisit).toBe(false);

    const turnedOff = new SavingPreferences(memoryStorage());
    turnedOff.answerFirstVisit({ place: "later", isQuestionOff: true });
    expect(turnedOff.newDiagramPlace).toBeNull();
    expect(turnedOff.shouldAskOnFirstVisit).toBe(false);
  });

  test("PG-11.4 Decide later asks again on the next visit", () => {
    const storage = memoryStorage();
    new SavingPreferences(storage).answerFirstVisit({ place: "later", isQuestionOff: false });
    const nextVisit = new SavingPreferences(storage);
    expect(nextVisit.newDiagramPlace).toBeNull();
    expect(nextVisit.shouldAskOnFirstVisit).toBe(true);
  });

  test("PG-11.4 the answers are remembered in this browser", () => {
    const storage = memoryStorage();
    new SavingPreferences(storage).answerFirstVisit({ place: "device", isQuestionOff: true });
    expect(JSON.parse(storage.entries.get(savingPreferencesStorageKey) ?? "{}")).toEqual({
      newDiagramPlace: "device",
      isFirstVisitQuestionOn: false,
      isAutosaveOn: true,
      isReopenLastDiagramOn: true,
      lastSavePlace: null,
    });
    const nextVisit = new SavingPreferences(storage);
    expect(nextVisit.newDiagramPlace).toBe("device");
    expect(nextVisit.isFirstVisitQuestionOn).toBe(false);

    nextVisit.update({ newDiagramPlace: "browser", isFirstVisitQuestionOn: true });
    expect(new SavingPreferences(storage).newDiagramPlace).toBe("browser");
    expect(new SavingPreferences(storage).isFirstVisitQuestionOn).toBe(true);
  });

  test("PG-17.2 autosave is on by default and remembered", () => {
    const storage = memoryStorage();
    const preferences = new SavingPreferences(storage);
    expect(preferences.isAutosaveOn).toBe(true);
    preferences.update({ isAutosaveOn: false });
    expect(new SavingPreferences(storage).isAutosaveOn).toBe(false);
  });

  test("PG-11.2 the place used last is remembered in this browser", () => {
    const storage = memoryStorage();
    const preferences = new SavingPreferences(storage);
    expect(preferences.lastSavePlace).toBeNull();
    preferences.update({ lastSavePlace: "download" });
    expect(new SavingPreferences(storage).lastSavePlace).toBe("download");
    const badPlace = new SavingPreferences(
      memoryStorage({ [savingPreferencesStorageKey]: JSON.stringify({ lastSavePlace: "moon" }) }),
    );
    expect(badPlace.lastSavePlace).toBeNull();
  });

  test("bad stored answers fall back to the defaults field by field", () => {
    const notJson = new SavingPreferences(
      memoryStorage({ [savingPreferencesStorageKey]: "not json" }),
    );
    expect(notJson.shouldAskOnFirstVisit).toBe(true);
    expect(notJson.isAutosaveOn).toBe(true);

    const halfStored = new SavingPreferences(
      memoryStorage({
        [savingPreferencesStorageKey]: JSON.stringify({
          newDiagramPlace: "moon",
          isAutosaveOn: false,
        }),
      }),
    );
    expect(halfStored.newDiagramPlace).toBeNull();
    expect(halfStored.isFirstVisitQuestionOn).toBe(true);
    expect(halfStored.isAutosaveOn).toBe(false);
  });

  test("a storage that throws keeps the answers for this visit", () => {
    const preferences = new SavingPreferences({
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    preferences.update({ isAutosaveOn: false });
    expect(preferences.isAutosaveOn).toBe(false);
  });

  test("This device is offered only where files can be written", () => {
    expect(newDiagramPlaceChoices(true)).toEqual(["device", "browser", "later"]);
    expect(newDiagramPlaceChoices(false)).toEqual(["browser", "later"]);
  });
});
