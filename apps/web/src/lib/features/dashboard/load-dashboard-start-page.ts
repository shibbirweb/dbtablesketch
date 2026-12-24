// The server's start page, loaded only where it is shown. The build's constant is read here itself,
// not through app-info.ts, so the import is removed with its branch and the static build has none of
// the dashboard's or the launchpad's code or markup (as sample-diagrams.ts does for the preview).
/** Loads the dashboard's page; undefined in the static build. */
export const loadDashboardStartPage =
  __APP_MODE__ === "server"
    ? async () => (await import("./dashboard-start-page.svelte")).default
    : undefined;
