// Opening a link that holds a schema (PG-04) is loaded when the start page has such a link, so it
// is not part of the first load; the idle prefetch (app-prefetch.ts) also loads it, so links to a
// text open offline (PG-10.2).
export const loadDiagramLinkOpening = () => import("./open-diagram-link.ts");
export const loadLinkProblemDialog = () => import("./link-problem-dialog.svelte");
export const loadOpenedLinkLog = () => import("./opened-link-log.svelte");
