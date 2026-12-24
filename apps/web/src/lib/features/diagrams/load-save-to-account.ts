// Save to account (PG-03), loaded when it is first needed; only a server has accounts. The build's
// constant is read here itself, so the static build has none of its code (as in
// load-dashboard-start-page.ts).
/** Loads the move of a playground diagram to an account; undefined in the static build. */
export const loadSaveToAccount =
  __APP_MODE__ === "server"
    ? async () => (await import("./save-to-account.svelte")).default
    : undefined;
