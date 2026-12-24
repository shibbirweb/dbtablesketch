// The server build's start page is ready before the page shows, since it follows the navigation that
// opened it (start-page-arrival.svelte.ts).
import { loadDashboardStartPage } from "#lib/features/dashboard/load-dashboard-start-page.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = async () => ({
  DashboardStartPage: await loadDashboardStartPage?.(),
});
