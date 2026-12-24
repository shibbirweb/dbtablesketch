// A short-lived core session on a worker of its own, for a new diagram or an imported file.
import { appVersion } from "#lib/app-info.ts";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { TableCap } from "#lib/state/table-cap.ts";
import type { DiagramPlace } from "#lib/storage/diagram-place.ts";

export async function startShortSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  await session.start(appVersion);
  return session;
}

/** Starts the short sessions that make diagrams for this place, with its table cap (PG-02.3). */
export function shortSessionStarter(
  place: Pick<DiagramPlace, "readTableCap">,
): () => Promise<CoreSession> {
  const { readTableCap } = place;
  if (readTableCap === undefined) {
    return startShortSession;
  }
  return async () => {
    const session = await startShortSession();
    session.tableCap = new TableCap(readTableCap());
    return session;
  };
}
