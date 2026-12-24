// The Schema field (DB-09) is loaded when a table's settings are first shown, so it is not part of
// the first load; the idle prefetch (app-prefetch.ts) also loads it, so schemas can be edited with
// the network gone (PG-10.2).
export const loadSchemaFieldEditor = () => import("./schema-field-editor.svelte");
