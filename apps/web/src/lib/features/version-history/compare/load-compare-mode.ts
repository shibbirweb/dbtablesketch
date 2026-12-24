// Compare mode is loaded when it is first opened, so it is no part of the first load; the idle
// prefetch (app-prefetch.ts) also loads it, so it works offline (PG-10.2).
export const loadCompareMode = () => import("./compare-mode.svelte");
