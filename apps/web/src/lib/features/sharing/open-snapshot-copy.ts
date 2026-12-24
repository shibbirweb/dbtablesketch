// Open a copy on a snapshot's page (PG-07.5): signed in, a draft that only Save stores on the
// server; signed out, a diagram of the playground, not saved yet. While the playground is closed a
// signed-out visitor signs in first and comes back to the snapshot.
import { goto } from "$app/navigation";
import { resolve } from "$app/paths";

import { copyDocument } from "#lib/features/diagram-links/document-copy.ts";
import type { OpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
import { shortSessionStarter } from "#lib/features/diagrams/start-short-session.ts";
import { readToolVisitor } from "#lib/features/tools/tool-visitor.ts";
import { messages } from "#lib/i18n/en.ts";
import { AuthClient } from "#lib/server-api/auth-client.ts";
import { PlaygroundClient } from "#lib/server-api/playground-client.ts";
import { createPlaygroundPlace, type DiagramPlace } from "#lib/storage/diagram-place.ts";

/** Opens the document as a new diagram of `place`; throws when it cannot be opened there. */
export async function openCopyIn(
  place: DiagramPlace,
  handOff: OpenedFileHandOff,
  document: ArrayBuffer,
): Promise<void> {
  const session = await shortSessionStarter(place)();
  let diagramId: string;
  try {
    const copy = await copyDocument(session, document);
    diagramId = copy.diagramId;
    handOff.put(diagramId, copy.file);
  } finally {
    session.close();
  }
  // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
  await goto(place.diagramPath(diagramId));
}

/** Opens the copy where this visitor of the server draws; `serverPlace` keeps an account's diagrams. */
export async function openCopyForVisitor(
  serverPlace: DiagramPlace,
  handOff: OpenedFileHandOff,
  snapshot: { snapshotId: string; document: ArrayBuffer },
): Promise<void> {
  const playgroundClient = new PlaygroundClient(messages.accountPages);
  const visitor = await readToolVisitor(new AuthClient(messages.accountPages), playgroundClient);
  if (visitor === "needs_sign_in") {
    const snapshotPage = resolve("/snapshot/[snapshotId]", { snapshotId: snapshot.snapshotId });
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the resolved sign-in page with its `next`
    await goto(`${resolve("/login")}?next=${encodeURIComponent(snapshotPage)}`);
    return;
  }
  const place =
    visitor === "signed_in"
      ? serverPlace
      : createPlaygroundPlace(() => playgroundClient.readTableCap());
  await openCopyIn(place, handOff, snapshot.document);
}
