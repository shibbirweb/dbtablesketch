// How this browser draws the canvas (CV-25.1, D2 of the canvas-lines-and-detail plan): Optimized
// view, off by default, hides table rows when zoomed out so very large diagrams stay fast. It is
// about how fast this computer draws, so it is remembered in this browser, not in the diagram.

export const viewPreferencesStorageKey = "dbtablesketch.view-preferences";

type StoredViewPreferences = {
  isOptimizedViewOn: boolean;
};

type ViewPreferencesStorage = Pick<Storage, "getItem" | "setItem">;

const defaults: StoredViewPreferences = {
  isOptimizedViewOn: false,
};

function readStoredViewPreferences(storage: ViewPreferencesStorage | null): StoredViewPreferences {
  let stored: unknown;
  try {
    const storedText = storage?.getItem(viewPreferencesStorageKey) ?? null;
    stored = storedText ? JSON.parse(storedText) : null;
  } catch {
    stored = null;
  }
  if (typeof stored !== "object" || stored === null) {
    return { ...defaults };
  }
  const fields = stored as Partial<Record<keyof StoredViewPreferences, unknown>>;
  return {
    isOptimizedViewOn:
      typeof fields.isOptimizedViewOn === "boolean"
        ? fields.isOptimizedViewOn
        : defaults.isOptimizedViewOn,
  };
}

function browserStorage(): ViewPreferencesStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export class ViewPreferences {
  /** Levels of detail and rectangles when zoomed out (PF-01.2, PF-01.6); off keeps every row. */
  isOptimizedViewOn = $state(false);

  readonly #storage: ViewPreferencesStorage | null;

  constructor(storage: ViewPreferencesStorage | null = browserStorage()) {
    this.#storage = storage;
    this.isOptimizedViewOn = readStoredViewPreferences(storage).isOptimizedViewOn;
  }

  setOptimizedView(isOn: boolean): void {
    this.isOptimizedViewOn = isOn;
    const stored: StoredViewPreferences = { isOptimizedViewOn: isOn };
    try {
      this.#storage?.setItem(viewPreferencesStorageKey, JSON.stringify(stored));
    } catch {
      // Storage can be blocked (private windows); the switch then lasts for this visit only.
    }
  }
}
