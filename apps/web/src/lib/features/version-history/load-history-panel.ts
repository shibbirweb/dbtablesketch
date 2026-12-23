// The History tab's content is loaded when the tab is first shown, version history's dialogs when
// one is first opened, and the real editor's versions with either, so none is part of the first
// load; the idle prefetch (app-prefetch.ts) also loads them, so they work offline (PG-10.2).
export const loadHistoryPanel = () => import("./history-panel.svelte");
export const loadVersionDialogs = () => import("./version-dialogs.svelte");

/** The classes behind the real editor's versions; the design preview keeps its own in memory. */
export async function loadVersionHistoryState() {
  const [{ VersionHistoryState }, { saveBeforeTagging }, { replaceWithVersion }] =
    await Promise.all([
      import("./version-history-state.svelte.ts"),
      import("./save-before-tagging.ts"),
      import("./replace-with-version.ts"),
    ]);
  return { VersionHistoryState, saveBeforeTagging, replaceWithVersion };
}
