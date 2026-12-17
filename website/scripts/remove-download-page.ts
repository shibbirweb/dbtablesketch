// Runs after `next build` (D4 of the download-page plan): while no release is shown, removes the
// exported `/download/` page, so the site has no Download page and `/download/` answers its 404
// (WS-07.1). Next's static export cannot leave a page out by itself: an empty
// `generateStaticParams()` fails the build.
//
//     bun scripts/remove-download-page.ts
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import { shownReleaseFilePath } from "./fetch-shown-release";

/** Removes `<siteFolder>/download/` when the shown release file holds null; true when it did. */
export function removeDownloadPageWithoutRelease({
  siteFolder,
  releaseFilePath,
}: {
  siteFolder: string;
  releaseFilePath: string;
}): boolean {
  const shownRelease: unknown = JSON.parse(readFileSync(releaseFilePath, "utf8"));
  if (shownRelease !== null) {
    return false;
  }
  rmSync(join(siteFolder, "download"), { recursive: true, force: true });
  return true;
}

if (import.meta.main) {
  const isRemoved = removeDownloadPageWithoutRelease({
    siteFolder: join(import.meta.dir, "..", "out"),
    releaseFilePath: shownReleaseFilePath,
  });
  console.log(
    isRemoved
      ? "No release is shown; removed the /download/ page."
      : "A release is shown; kept the /download/ page.",
  );
}
