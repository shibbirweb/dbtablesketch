// A stored first-visit answer (PG-11.4), so tests that are not about the first-visit question
// never meet it. The Playwright configs put it in every test's storage state; a test about the
// question starts with an empty storage state instead. Autosave (PG-17) is on, as by default;
// spec files about saving by hand take the state with Autosave off (`autosaveOffStorageState`).

/**
 * The entry `SavingPreferences` reads (`src/lib/features/diagrams/saving-preferences.svelte.ts`;
 * its runes cannot load in the Playwright config, so the key is repeated here).
 */
function savingPreferencesEntry(isAutosaveOn: boolean, isReopenLastDiagramOn = false) {
  return {
    name: "dbtablesketch.saving-preferences",
    value: JSON.stringify({
      newDiagramPlace: "browser",
      isFirstVisitQuestionOn: false,
      isAutosaveOn,
      isReopenLastDiagramOn,
    }),
  };
}

export const firstVisitAnswered = savingPreferencesEntry(true);

/** The `use.storageState` for the app served at this origin. */
export function answeredStorageState(origin: string) {
  return {
    cookies: [],
    origins: [{ origin, localStorage: [firstVisitAnswered] }],
  };
}

/**
 * The same with Autosave off, for spec files whose edits must stay unsaved until the test saves
 * (unsaved changes questions, recovery drafts, Save on a linked file): `test.use({ storageState:
 * autosaveOffStorageState(appOrigin) })`.
 */
export function autosaveOffStorageState(origin: string) {
  return {
    cookies: [],
    origins: [{ origin, localStorage: [savingPreferencesEntry(false)] }],
  };
}

/** The answered state with reopening the last diagram on (PG-08.9), which other tests turn off. */
export function reopenLastDiagramStorageState(origin: string) {
  return {
    cookies: [],
    origins: [{ origin, localStorage: [savingPreferencesEntry(true, true)] }],
  };
}
