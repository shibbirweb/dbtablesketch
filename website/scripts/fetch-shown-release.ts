// Picks the release the site shows and checks it before `next build` (WS-07.1, WS-07.2, D1 of
// docs/plans/tasks/download-page/README.md). Writes lib/download/shown-release.generated.json,
// the one file every page reads: `null` while no release has a manifest, else the checked
// release. A release whose manifest disagrees with its assets or SHA256SUMS fails the build with
// every problem listed.
//
//     bun scripts/fetch-shown-release.ts
//
// Reads GitHub's Releases API (with GITHUB_TOKEN as a bearer token when set), or the fixture file
// SITE_RELEASES_FIXTURE names: `{ "releases": [...], "assetTexts": { "<download url>": "..." } }`.
// A failed request in CI (CI set) or a broken fixture fails the build; on a laptop without the
// network it writes `null` with a warning.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { manifestFileName, sumsFileName } from "../../scripts/release/release-assets";
import {
  type GitHubRelease,
  pickShownRelease,
  type ShownRelease,
  shownReleaseFrom,
} from "../lib/download/shown-release";

export const shownReleaseFilePath = join(
  import.meta.dir,
  "..",
  "lib",
  "download",
  "shown-release.generated.json",
);

const repository = "shibbirweb/dbtablesketch";

/** A fixture release list: the API's answer and each asset's text, keyed by its download URL. */
export type ReleasesFixture = {
  releases: GitHubRelease[];
  assetTexts: Record<string, string>;
};

/** Where the releases and their assets' text come from: the API or a fixture. */
export type ReleaseSource = {
  listReleases: () => Promise<GitHubRelease[]>;
  readAssetText: (downloadUrl: string) => Promise<string>;
};

/** The releases of a fixture file (SITE_RELEASES_FIXTURE). */
export function fixtureReleaseSource(fixturePath: string): ReleaseSource {
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as ReleasesFixture;
  return {
    listReleases: async () => fixture.releases,
    readAssetText: async (downloadUrl) => {
      const text = fixture.assetTexts[downloadUrl];
      if (text === undefined) {
        throw new Error(`The fixture ${fixturePath} has no text for ${downloadUrl}`);
      }
      return text;
    },
  };
}

/** The repository's releases from GitHub's Releases API. */
export function gitHubReleaseSource({
  token,
  apiUrl,
}: {
  token: string;
  apiUrl: string;
}): ReleaseSource {
  return {
    listReleases: async () => {
      const response = await fetch(`${apiUrl}/repos/${repository}/releases?per_page=100`, {
        headers: {
          accept: "application/vnd.github+json",
          "x-github-api-version": "2022-11-28",
          ...(token === "" ? {} : { authorization: `Bearer ${token}` }),
        },
      });
      if (!response.ok) {
        throw new Error(`GitHub answered ${response.status} for the releases list`);
      }
      return (await response.json()) as GitHubRelease[];
    },
    // Release assets of a public repository download without a token, and the download
    // redirects to another host, which must never receive the token.
    readAssetText: async (downloadUrl) => {
      const response = await fetch(downloadUrl);
      if (!response.ok) {
        throw new Error(`Downloading ${downloadUrl} answered ${response.status}`);
      }
      return await response.text();
    },
  };
}

/** The checked shown release, null when no release has a manifest, or the problems that fail the build. */
export async function readShownRelease(
  source: ReleaseSource,
): Promise<{ shownRelease: ShownRelease | null } | { problems: string[] }> {
  const release = pickShownRelease(await source.listReleases());
  if (release === null) {
    return { shownRelease: null };
  }
  const assetText = async (fileName: string): Promise<string> => {
    const asset = release.assets.find((candidate) => candidate.name === fileName);
    return asset === undefined ? "" : await source.readAssetText(asset.browser_download_url);
  };
  const result = shownReleaseFrom({
    release,
    manifestText: await assetText(manifestFileName),
    sha256SumsText: await assetText(sumsFileName),
  });
  if ("problems" in result) {
    return {
      problems: result.problems.map((problem) => `${release.tag_name}: ${problem}`),
    };
  }
  return result;
}

/** Writes the generated file every page reads. */
export function writeShownRelease(filePath: string, shownRelease: ShownRelease | null): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(shownRelease, null, 2)}\n`);
}

/** Runs the step; returns the exit code. */
export async function runFetchShownRelease({
  filePath,
  fixturePath,
  token,
  apiUrl,
  isCi,
}: {
  filePath: string;
  fixturePath: string;
  token: string;
  apiUrl: string;
  isCi: boolean;
}): Promise<number> {
  // Written first, so the type check and every import find the file even when the step fails.
  writeShownRelease(filePath, null);
  let result: Awaited<ReturnType<typeof readShownRelease>>;
  try {
    const source =
      fixturePath === ""
        ? gitHubReleaseSource({ token, apiUrl })
        : fixtureReleaseSource(fixturePath);
    result = await readShownRelease(source);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (isCi || fixturePath !== "") {
      console.error(`Could not read the releases: ${message}`);
      return 1;
    }
    console.warn(`Could not read the releases (${message}); the site shows no release.`);
    return 0;
  }
  if ("problems" in result) {
    console.error("The shown release fails its checks:");
    for (const problem of result.problems) {
      console.error(`- ${problem}`);
    }
    return 1;
  }
  writeShownRelease(filePath, result.shownRelease);
  console.log(
    result.shownRelease === null
      ? "No release with a manifest; the site shows no release."
      : `The site shows ${result.shownRelease.version}.`,
  );
  return 0;
}

if (import.meta.main) {
  process.exitCode = await runFetchShownRelease({
    filePath: shownReleaseFilePath,
    fixturePath: process.env.SITE_RELEASES_FIXTURE ?? "",
    token: process.env.GITHUB_TOKEN ?? "",
    apiUrl: process.env.GITHUB_API_URL ?? "https://api.github.com",
    isCi: (process.env.CI ?? "") !== "" && process.env.CI !== "false",
  });
}
