// Snapshot links of a server's playground in the design preview (PG-07.3): nothing is sent, and the
// link leads to the preview's own snapshot page.
import { resolve } from "$app/paths";

import type { SnapshotLinkMaker } from "#lib/features/sharing/snapshot-link-maker.ts";
import { shareMessages } from "#lib/i18n/share-messages.ts";

export const previewPlaygroundLinkMaker: SnapshotLinkMaker = {
  isAskedFirst: true,
  labels: shareMessages.snapshot.onTheServer,
  makeLink: async () => {
    const snapshotPage = resolve("/design-preview/shared-view/[[state]]", { state: "snapshot" });
    return { kind: "made", link: new URL(snapshotPage, location.origin).href };
  },
};
