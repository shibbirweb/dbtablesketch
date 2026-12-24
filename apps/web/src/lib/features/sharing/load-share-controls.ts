// The owner's sharing controls, loaded when a diagram that can be shared is open, and Manage access
// when it is first opened. Only a server has them (SH-01.9), so the static build has them for the
// design preview alone, and never the share image, which only a server keeps; the build's constants are read here (as in load-save-to-account.ts).
export const loadShareControls =
  __APP_MODE__ === "server" || __HAS_DESIGN_PREVIEW__
    ? () => import("./share-controls.ts")
    : undefined;

export const loadManageAccessDialog =
  __APP_MODE__ === "server" || __HAS_DESIGN_PREVIEW__
    ? () => import("./manage-access-dialog.svelte")
    : undefined;

/** Share where only a snapshot link is shared (PG-07.1, SH-01.9): the static build. */
export const loadSnapshotShare =
  __APP_MODE__ === "static"
    ? async () => (await import("./snapshot-share.svelte")).default
    : undefined;

/** The Snapshot link dialog, for the prefetch: the button loads it when it is first clicked. */
export const loadSnapshotDialog =
  __APP_MODE__ === "static" ? () => import("./snapshot-dialog.svelte") : undefined;

/** The image of a public diagram (SH-04.2), loaded with the first one sent. */
export const loadShareImage =
  __APP_MODE__ === "server" ? () => import("./share-image.ts") : undefined;
