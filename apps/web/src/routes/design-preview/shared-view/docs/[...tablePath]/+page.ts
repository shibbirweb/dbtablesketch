// Not found in a build without the design preview (vite.config.ts).
import { error } from "@sveltejs/kit";

import { loadPreviewSharedView } from "#lib/features/sharing/load-preview-shared-view.ts";

export function load(): void {
  if (loadPreviewSharedView === undefined) {
    error(404, "Not Found");
  }
}
