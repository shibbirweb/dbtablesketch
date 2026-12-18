// How this browser draws the canvas (CV-25.1, D2 of the canvas-lines-and-detail plan): Optimized
// view, off by default, hides table rows when zoomed out so very large diagrams stay fast. It is
// about how fast this computer draws, so it is remembered in this browser, not in the diagram.
import { browserStorage, type PreferencesStorage } from "./saving-preferences.svelte.ts";

export const viewPreferencesStorageKey = "dbtablesketch.view-preferences";

/** Only a stored `true` turns it on: a missing, broken or unreadable value reads as off. */
function readIsOptimizedViewOn(storage: PreferencesStorage | null): boolean {
  try {
    return (
      JSON.parse(storage?.getItem(viewPreferencesStorageKey) ?? "null")?.isOptimizedViewOn === true
    );
  } catch {
    return false;
  }
}

export class ViewPreferences {
  /** Levels of detail and rectangles when zoomed out (PF-01.2, PF-01.6); off keeps every row. */
  isOptimizedViewOn = $state(false);

  readonly #storage: PreferencesStorage | null;

  constructor(storage: PreferencesStorage | null = browserStorage()) {
    this.#storage = storage;
    this.isOptimizedViewOn = readIsOptimizedViewOn(storage);
  }

  setOptimizedView(isOn: boolean): void {
    this.isOptimizedViewOn = isOn;
    try {
      this.#storage?.setItem(
        viewPreferencesStorageKey,
        JSON.stringify({ isOptimizedViewOn: isOn }),
      );
    } catch {
      // Storage can be blocked (private windows); the switch then lasts for this visit only.
    }
  }
}
