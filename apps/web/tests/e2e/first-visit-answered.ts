// A stored first-visit answer (PG-11.4), so tests that are not about the first-visit question
// never meet it. The Playwright configs put it in every test's storage state; a test about the
// question starts with an empty storage state instead.

/**
 * The entry `SavingPreferences` reads (`src/lib/features/diagrams/saving-preferences.svelte.ts`;
 * its runes cannot load in the Playwright config, so the key is repeated here).
 */
export const firstVisitAnswered = {
  name: "dbtablesketch.saving-preferences",
  value: JSON.stringify({
    newDiagramPlace: "browser",
    isFirstVisitQuestionOn: false,
    isAutosaveOn: true,
  }),
};

/** The `use.storageState` for the app served at this origin. */
export function answeredStorageState(origin: string) {
  return {
    cookies: [],
    origins: [{ origin, localStorage: [firstVisitAnswered] }],
  };
}
