// The design preview of the shared view and the embed: not found in a build without the preview
// (vite.config.ts) and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewSharedView } from "#lib/features/sharing/load-preview-shared-view.ts";

import type { PageLoad } from "./$types";

const views = ["shared", "not-shared", "embed"] as const;

export const load: PageLoad = ({ params }) => {
  const view = views.find((name) => name === (params.state ?? "shared"));
  if (loadPreviewSharedView === undefined || view === undefined) {
    error(404, "Not Found");
  }
  return { view };
};
