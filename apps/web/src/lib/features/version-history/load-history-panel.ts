// The History tab's content is loaded when the tab is first shown, and version history's dialogs
// when one is first opened, so neither is part of the first load; the idle prefetch
// (app-prefetch.ts) also loads them, so they work offline (PG-10.2).
export const loadHistoryPanel = () => import("./history-panel.svelte");
export const loadVersionDialogs = () => import("./version-dialogs.svelte");
