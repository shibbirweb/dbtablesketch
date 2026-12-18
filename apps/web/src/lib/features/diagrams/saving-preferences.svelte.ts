// Where new diagrams are saved, whether the first visit asks about it, autosave and the place Save
// as used last (PG-11.2, PG-11.4, PG-17.2, D5 and D6 of the saving plan). The answers are remembered in this browser; the
// Preferences dialog and the first-visit question change them.

import type { SavePlace } from "./save-places.ts";

/** "later" is Decide later: the work stays a recovery draft until the first Save (D5). */
export type NewDiagramPlace = "device" | "browser" | "later";

export const savingPreferencesStorageKey = "dbtablesketch.saving-preferences";

type StoredPreferences = {
  newDiagramPlace: NewDiagramPlace | null;
  isFirstVisitQuestionOn: boolean;
  isAutosaveOn: boolean;
  /** Opening the app without a diagram link reopens the last diagram (PG-08.9, D13); not in Preferences. */
  isReopenLastDiagramOn: boolean;
  /** The place Save as used last, selected the next time it opens (PG-11.2). */
  lastSavePlace: SavePlace | null;
};

export type PreferencesStorage = Pick<Storage, "getItem" | "setItem">;

const defaults: StoredPreferences = {
  newDiagramPlace: null,
  isFirstVisitQuestionOn: true,
  isAutosaveOn: true,
  isReopenLastDiagramOn: true,
  lastSavePlace: null,
};

const newDiagramPlaces: NewDiagramPlace[] = ["device", "browser", "later"];
const savePlaces: SavePlace[] = ["device", "browser", "download"];

function readStoredPreferences(storage: PreferencesStorage | null): StoredPreferences {
  let stored: unknown;
  try {
    const storedText = storage?.getItem(savingPreferencesStorageKey) ?? null;
    stored = storedText ? JSON.parse(storedText) : null;
  } catch {
    stored = null;
  }
  if (typeof stored !== "object" || stored === null) {
    return { ...defaults };
  }
  const fields = stored as Partial<Record<keyof StoredPreferences, unknown>>;
  return {
    newDiagramPlace: newDiagramPlaces.includes(fields.newDiagramPlace as NewDiagramPlace)
      ? (fields.newDiagramPlace as NewDiagramPlace)
      : defaults.newDiagramPlace,
    isFirstVisitQuestionOn:
      typeof fields.isFirstVisitQuestionOn === "boolean"
        ? fields.isFirstVisitQuestionOn
        : defaults.isFirstVisitQuestionOn,
    isAutosaveOn:
      typeof fields.isAutosaveOn === "boolean" ? fields.isAutosaveOn : defaults.isAutosaveOn,
    isReopenLastDiagramOn:
      typeof fields.isReopenLastDiagramOn === "boolean"
        ? fields.isReopenLastDiagramOn
        : defaults.isReopenLastDiagramOn,
    lastSavePlace: savePlaces.includes(fields.lastSavePlace as SavePlace)
      ? (fields.lastSavePlace as SavePlace)
      : defaults.lastSavePlace,
  };
}

/** This browser's local storage, or null where it is blocked. */
export function browserStorage(): PreferencesStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export class SavingPreferences {
  /** Null until a place is chosen; Decide later chooses none. */
  newDiagramPlace = $state<NewDiagramPlace | null>(null);
  isFirstVisitQuestionOn = $state(true);
  isAutosaveOn = $state(true);
  isReopenLastDiagramOn = $state(true);
  /** The place Save as used last (PG-11.2); null before the first Save as in this browser. */
  lastSavePlace = $state<SavePlace | null>(null);

  readonly #storage: PreferencesStorage | null;

  constructor(storage: PreferencesStorage | null = browserStorage()) {
    this.#storage = storage;
    const stored = readStoredPreferences(storage);
    this.newDiagramPlace = stored.newDiagramPlace;
    this.isFirstVisitQuestionOn = stored.isFirstVisitQuestionOn;
    this.isAutosaveOn = stored.isAutosaveOn;
    this.isReopenLastDiagramOn = stored.isReopenLastDiagramOn;
    this.lastSavePlace = stored.lastSavePlace;
  }

  /** The question shows while no place is chosen (Decide later chooses none) and it is on. */
  get shouldAskOnFirstVisit(): boolean {
    return this.newDiagramPlace === null && this.isFirstVisitQuestionOn;
  }

  /** Decide later leaves the place unchosen, so the next visit asks again unless turned off. */
  answerFirstVisit(answer: { place: NewDiagramPlace; isQuestionOff: boolean }): void {
    this.update({
      newDiagramPlace: answer.place === "later" ? null : answer.place,
      isFirstVisitQuestionOn: !answer.isQuestionOff,
    });
  }

  update(changes: Partial<StoredPreferences>): void {
    if (changes.newDiagramPlace !== undefined) {
      this.newDiagramPlace = changes.newDiagramPlace;
    }
    if (changes.isFirstVisitQuestionOn !== undefined) {
      this.isFirstVisitQuestionOn = changes.isFirstVisitQuestionOn;
    }
    if (changes.isAutosaveOn !== undefined) {
      this.isAutosaveOn = changes.isAutosaveOn;
    }
    if (changes.isReopenLastDiagramOn !== undefined) {
      this.isReopenLastDiagramOn = changes.isReopenLastDiagramOn;
    }
    if (changes.lastSavePlace !== undefined) {
      this.lastSavePlace = changes.lastSavePlace;
    }
    this.#write();
  }

  #write(): void {
    const stored: StoredPreferences = {
      newDiagramPlace: this.newDiagramPlace,
      isFirstVisitQuestionOn: this.isFirstVisitQuestionOn,
      isAutosaveOn: this.isAutosaveOn,
      isReopenLastDiagramOn: this.isReopenLastDiagramOn,
      lastSavePlace: this.lastSavePlace,
    };
    try {
      this.#storage?.setItem(savingPreferencesStorageKey, JSON.stringify(stored));
    } catch {
      // Storage can be blocked (private windows); the answers then last for this visit only.
    }
  }
}

/** This device only where the File System Access API exists (D8). */
export function newDiagramPlaceChoices(canWriteFiles: boolean): NewDiagramPlace[] {
  return canWriteFiles ? ["device", "browser", "later"] : ["browser", "later"];
}
