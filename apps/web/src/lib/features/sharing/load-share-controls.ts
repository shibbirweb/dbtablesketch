// The owner's sharing controls, loaded when a diagram that can be shared is open, and Manage access
// when it is first opened. Only a server has them (SH-01.9), so the static build has them for the
// design preview alone, and never the share image, which only a server keeps; the build's constants are read here (as in load-save-to-account.ts).
import type { SnapshotLinkMaker } from "./snapshot-link-maker.ts";

export const loadShareControls =
  __APP_MODE__ === "server" || __HAS_DESIGN_PREVIEW__
    ? () => import("./share-controls.ts")
    : undefined;

export const loadManageAccessDialog =
  __APP_MODE__ === "server" || __HAS_DESIGN_PREVIEW__
    ? () => import("./manage-access-dialog.svelte")
    : undefined;

/** Share where only a snapshot link is shared (PG-07, SH-01.9): the static build and /draw. */
export const loadSnapshotShare = async () => (await import("./snapshot-share.svelte")).default;

/** The Snapshot link dialog, loaded when Share is first clicked. */
export const loadSnapshotDialog = () => import("./snapshot-dialog.svelte");

/** What makes the link: a server's playground keeps the copy, the static build's link holds it. */
export const loadSnapshotLinkMaker: () => Promise<SnapshotLinkMaker> =
  __APP_MODE__ === "server"
    ? async () => (await import("./playground-link-maker.ts")).createPlaygroundLinkMaker()
    : async () => (await import("./diagram-link-maker.ts")).diagramLinkMaker;

/** The image of a public diagram (SH-04.2), loaded with the first one sent. */
export const loadShareImage =
  __APP_MODE__ === "server" ? () => import("./share-image.ts") : undefined;
