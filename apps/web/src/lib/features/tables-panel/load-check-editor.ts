// The check editors (CO-20) are loaded when a column's attributes or a table's checks are first
// shown, so they are not part of the first load; the idle prefetch (app-prefetch.ts) also loads
// them, so checks can be edited with the network gone (PG-10.2).
export const loadCheckEditor = () => import("./check-editor.svelte");
