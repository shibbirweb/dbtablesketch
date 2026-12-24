// Reads a saved diagram for its docs (DC-01.4): a core of its own checks the bytes and brings an
// older file up to date, in memory only, and is gone again before the page is shown. It takes no tab
// lock, keeps no recovery draft and saves nothing, so an editor open beside it notices nothing.
import type { Diagram } from "@dbtablesketch/core-protocol";

import { startShortSession } from "#lib/features/diagrams/start-short-session.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

export async function readSavedDocument(
  loadBytes: () => Promise<ArrayBuffer>,
  startSession: () => Promise<CoreSession> = startShortSession,
): Promise<Diagram> {
  // Both start at once; a diagram that is not there is told before the core has loaded.
  const starting = startSession();
  starting.catch(() => undefined);
  let bytes: ArrayBuffer;
  try {
    bytes = await loadBytes();
  } catch (error) {
    starting.then((session) => session.close()).catch(() => undefined);
    throw error;
  }
  const session = await starting;
  try {
    await session.open(bytes);
    // The core writes no file of a newer format; it has checked that this one can be shown.
    const checkedBytes = session.isReadOnly ? bytes : await session.serialize({ markSaved: false });
    return JSON.parse(new TextDecoder().decode(checkedBytes)) as Diagram;
  } finally {
    session.close();
  }
}
