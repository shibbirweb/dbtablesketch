// Only in the server build; the static build shares nothing (SH-01.9).
import { loadServerOnlyPage } from "#lib/server-api/server-only-page.ts";

export const load = loadServerOnlyPage;
