// The design preview of the shared view, its versions and the embed: not found in a build without the preview
// (vite.config.ts) and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewSharedView } from "#lib/features/sharing/load-preview-shared-view.ts";

import type { PageLoad } from "./$types";

const views = ["shared", "not-shared", "embed", "snapshot", "snapshot-expired"] as const;
/** The versions the preview ships with (preview-version-pages.ts), each a state of its own. */
const versionIds = ["first-draft", "reviewed-with-the-team"];

export const load: PageLoad = ({ params }) => {
  const state = params.state ?? "shared";
  const view = versionIds.includes(state)
    ? ("version" as const)
    : views.find((name) => name === state);
  if (loadPreviewSharedView === undefined || view === undefined) {
    error(404, "Not Found");
  }
  return { view, versionId: state };
};
