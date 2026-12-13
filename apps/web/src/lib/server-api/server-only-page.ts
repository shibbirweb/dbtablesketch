// Pages that exist only in the server build (/setup, /login): the static build answers them with
// the app's not-found page, so static mode shows no server-only UI (11-ui-architecture.md, Mode
// and capabilities).
import { error } from "@sveltejs/kit";

import { isServerMode } from "#lib/app-info.ts";

/** A page's `load`: not found unless this is the server build. */
export function loadServerOnlyPage(): void {
  if (!isServerMode) {
    error(404, "Not Found");
  }
}
