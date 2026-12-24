// A short-lived core session on a worker of its own, for a new diagram or an imported file.
import { appVersion } from "#lib/app-info.ts";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

export async function startShortSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  await session.start(appVersion);
  return session;
}
