// The History tab's content is loaded when the tab is first shown, so it is not part of the first
// load; the idle prefetch (app-prefetch.ts) also loads it, so it works offline (PG-10.2).
export const loadHistoryPanel = () => import("./history-panel.svelte");
