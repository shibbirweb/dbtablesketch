// The DBML text of the document a core session has open.
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import type { CodeSource } from "./code-pane-state.svelte.ts";

export function sessionCodeSource(
  session: Pick<CoreSession, "openCode" | "closeCode">,
): CodeSource {
  return {
    read: async () => (await session.openCode()).text,
    // A session that ended has nothing to close.
    release: () => void session.closeCode().catch(() => undefined),
  };
}
