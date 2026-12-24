// The design preview of the tools pages: not found in a build without the preview (vite.config.ts)
// and for a tool there is none of.
import { error } from "@sveltejs/kit";

import { loadPreviewTools } from "#lib/features/tools/load-preview-tools.ts";
import { toolPageNames } from "#lib/features/tools/tool-pages.ts";

import type { PageLoad } from "./$types";

export const load: PageLoad = ({ params }) => {
  const pageName = toolPageNames.find((name) => name === params.toolName) ?? null;
  const isKnown = params.toolName === undefined || pageName !== null;
  if (loadPreviewTools === undefined || !isKnown) {
    error(404, "Not Found");
  }
  return { pageName };
};
