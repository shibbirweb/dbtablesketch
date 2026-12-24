// How this browser shows a diagram: Optimized view (CV-25.1, D2 of the canvas-lines-and-detail
// plan), off by default, hides table rows when zoomed out so very large diagrams stay fast, and the
// code editor's side in Split (CM-01.5). Both are about this computer and the person at it, so they
// are remembered in this browser, not in the diagram.
import { browserStorage, type PreferencesStorage } from "./saving-preferences.svelte.ts";

export const viewPreferencesStorageKey = "dbtablesketch.view-preferences";

export type CodeEditorSide = "left" | "right";
export const codeEditorSides: readonly CodeEditorSide[] = ["left", "right"];

type StoredViewPreferences = { isOptimizedViewOn: boolean; codeEditorSide: CodeEditorSide };

/** Only values this app writes count: missing, broken or unreadable ones read as the defaults. */
function readStoredPreferences(storage: PreferencesStorage | null): StoredViewPreferences {
  let fields: Record<string, unknown> | null = null;
  try {
    fields = JSON.parse(storage?.getItem(viewPreferencesStorageKey) ?? "null");
  } catch {
    // The defaults.
  }
  return {
    isOptimizedViewOn: fields?.isOptimizedViewOn === true,
    codeEditorSide: fields?.codeEditorSide === "right" ? "right" : "left",
  };
}

export class ViewPreferences {
  /** Levels of detail and rectangles when zoomed out (PF-01.2, PF-01.6); off keeps every row. */
  isOptimizedViewOn = $state(false);
  /** Where the code editor is in Split, beside the canvas. */
  codeEditorSide = $state<CodeEditorSide>("left");

  readonly #storage: PreferencesStorage | null;

  constructor(storage: PreferencesStorage | null = browserStorage()) {
    this.#storage = storage;
    const stored = readStoredPreferences(storage);
    this.isOptimizedViewOn = stored.isOptimizedViewOn;
    this.codeEditorSide = stored.codeEditorSide;
  }

  setOptimizedView(isOn: boolean): void {
    this.isOptimizedViewOn = isOn;
    this.#write({ isOptimizedViewOn: isOn });
  }

  setCodeEditorSide(side: CodeEditorSide): void {
    this.codeEditorSide = side;
    this.#write({ codeEditorSide: side });
  }

  /** The others are written as they are stored, so a change made in another tab stays. */
  #write(change: Partial<StoredViewPreferences>): void {
    const stored: StoredViewPreferences = { ...readStoredPreferences(this.#storage), ...change };
    try {
      this.#storage?.setItem(viewPreferencesStorageKey, JSON.stringify(stored));
    } catch {
      // Storage can be blocked (private windows); the choice then lasts for this visit only.
    }
  }
}
