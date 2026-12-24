// Only in the server build; a snapshot of the static build is in its link (PG-07.1).
import { loadServerOnlyPage } from "#lib/server-api/server-only-page.ts";

export const load = loadServerOnlyPage;
