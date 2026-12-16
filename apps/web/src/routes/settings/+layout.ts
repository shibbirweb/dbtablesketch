// Only in the server build; the static build answers every settings page with the not-found page.
import { loadServerOnlyPage } from "#lib/server-api/server-only-page.ts";

export const load = loadServerOnlyPage;
