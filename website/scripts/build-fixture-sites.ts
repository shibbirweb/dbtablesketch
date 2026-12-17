// Builds the website alone (no app) once per fixture release, for the Playwright projects that
// need a release which does not exist yet (D2 of the download-page plan): `with-release` (a beta
// with a manifest and an image) and `without-release` (no release). Each build is copied from
// `out` to its own folder. They run one after the other and before the main build, since every
// Next build writes into the same `.next` and `out`.
//
//     PAGES_BASE_PATH=/dbtablesketch bun scripts/build-fixture-sites.ts
import { execFileSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";
import { join } from "node:path";

import { normalizeBasePath } from "../../scripts/build-pages-site";

export type FixtureSiteBuild = {
  /** The Playwright project that tests this build. */
  projectName: "with-release" | "without-release";
  /** The releases fixture in `scripts/fixtures/releases/`. */
  fixtureFileName: string;
  /** The folder in `website/` the build is copied to. */
  siteFolderName: string;
};

export const fixtureSiteBuilds: readonly FixtureSiteBuild[] = [
  {
    projectName: "with-release",
    fixtureFileName: "beta-with-manifest.json",
    siteFolderName: "out-with-release",
  },
  {
    projectName: "without-release",
    fixtureFileName: "no-releases.json",
    siteFolderName: "out-without-release",
  },
];

/** Builds every fixture site into `<websiteFolder>/<siteFolderName>`. */
export function buildFixtureSites(websiteFolder: string, basePath: string): void {
  for (const build of fixtureSiteBuilds) {
    execFileSync("bun", ["run", "build"], {
      cwd: websiteFolder,
      stdio: "inherit",
      env: {
        ...process.env,
        NEXT_PUBLIC_BASE_PATH: basePath,
        SITE_RELEASES_FIXTURE: join(
          websiteFolder,
          "scripts",
          "fixtures",
          "releases",
          build.fixtureFileName,
        ),
      },
    });
    const siteFolder = join(websiteFolder, build.siteFolderName);
    rmSync(siteFolder, { recursive: true, force: true });
    cpSync(join(websiteFolder, "out"), siteFolder, { recursive: true });
  }
}

if (import.meta.main) {
  const basePath = normalizeBasePath(process.env.PAGES_BASE_PATH ?? "");
  buildFixtureSites(join(import.meta.dir, ".."), basePath);
  console.log(
    `\nFixture sites ready: ${fixtureSiteBuilds.map((build) => build.siteFolderName).join(", ")}.`,
  );
}
