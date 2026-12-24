// The design preview of the shared view: not found in a build without the preview (vite.config.ts)
// and for a state it does not have.
import { error } from "@sveltejs/kit";

import { loadPreviewSharedView } from "#lib/features/sharing/load-preview-shared-view.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = ({ params }) => {
  const isShared = params.state === undefined;
  if (loadPreviewSharedView === undefined || (!isShared && params.state !== "not-shared")) {
    error(404, "Not Found");
  }
  return { isShared };
};
