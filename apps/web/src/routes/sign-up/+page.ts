// Only in the server build; the static build answers with the not-found page.
import { loadServerOnlyPage } from "#lib/server-api/server-only-page.ts";

export const load = loadServerOnlyPage;
