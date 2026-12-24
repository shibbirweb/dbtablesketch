// The snapshot link of the static build (PG-07.1): it holds the diagram, and nothing is sent.
import { resolve } from "$app/paths";

import { snapshotLinkOf } from "#lib/features/diagram-links/snapshot-link.ts";
import { shareMessages } from "#lib/i18n/share-messages.ts";

import type { SnapshotLinkMaker } from "./snapshot-link-maker.ts";

export const diagramLinkMaker: SnapshotLinkMaker = {
  isAskedFirst: false,
  labels: shareMessages.snapshot.inTheLink,
  async makeLink(document) {
    try {
      const appAddress = new URL(resolve("/"), location.origin).href;
      const link = await snapshotLinkOf(document, appAddress);
      return link === null ? { kind: "too_large" } : { kind: "made", link };
    } catch (error) {
      return { kind: "failed", reason: (error as Error).message };
    }
  },
};
