// The shared view's History and its compare mode, loaded when each is first opened, so most
// visitors never fetch them. Compare mode has a loader of its own here: load-compare-mode.ts is in
// the first load (app-prefetch.ts), and importing it from here too would split it into one more
// file of the first load.
export const loadSharedHistory = () => import("./shared-history.svelte");
export const loadSharedCompareMode = () =>
  import("#lib/features/version-history/compare/compare-mode.svelte");
