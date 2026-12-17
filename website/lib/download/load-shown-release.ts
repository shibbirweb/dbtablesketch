import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { ShownRelease } from "./shown-release";

/**
 * The shown release, read when the site is built from the file `scripts/fetch-shown-release.ts`
 * wrote (D1 of the download-page plan); null without a release or before the step ran.
 */
export function loadShownRelease(): ShownRelease | null {
  const filePath = join(process.cwd(), "lib", "download", "shown-release.generated.json");
  if (!existsSync(filePath)) {
    return null;
  }
  return JSON.parse(readFileSync(filePath, "utf8")) as ShownRelease | null;
}
