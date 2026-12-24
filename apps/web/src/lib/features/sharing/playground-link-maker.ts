// The snapshot link of a server's playground (PG-07.3): the server keeps a copy of the diagram and
// the link names it. A refusal is said in the server's words, but for how long to wait.
import { messages } from "#lib/i18n/en.ts";
import { shareMessages } from "#lib/i18n/share-messages.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import { SnapshotClient } from "#lib/server-api/snapshot-client.ts";

import { snapshotPageLinkOf } from "./share-link.ts";
import type { MadeSnapshotLink, SnapshotLinkMaker } from "./snapshot-link-maker.ts";

export function createPlaygroundLinkMaker(
  client: Pick<SnapshotClient, "createSnapshot"> = new SnapshotClient(messages.accountPages),
): SnapshotLinkMaker {
  return {
    isAskedFirst: true,
    labels: shareMessages.snapshot.onTheServer,
    async makeLink(document) {
      try {
        return { kind: "made", link: snapshotPageLinkOf(await client.createSnapshot(document)) };
      } catch (error) {
        return refusalOf(error as Error);
      }
    },
  };
}

function refusalOf(error: Error): MadeSnapshotLink {
  // By its status too, since a proxy before the server may refuse the size with a page of its own.
  if (error instanceof AuthRequestError && error.status === 413) {
    return { kind: "too_large" };
  }
  if (
    error instanceof AuthRequestError &&
    error.code === "too_many_snapshots" &&
    error.retryAfterSeconds !== null
  ) {
    const minutes = Math.ceil(error.retryAfterSeconds / 60);
    return { kind: "failed", reason: shareMessages.snapshot.tooMany(minutes) };
  }
  return { kind: "failed", reason: error.message };
}
