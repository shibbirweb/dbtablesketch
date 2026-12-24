// Only in the server build; the static build is the playground itself, at `/`.
import { loadServerOnlyPage } from "#lib/server-api/server-only-page.ts";

export const load = loadServerOnlyPage;
