// The release the site shows on its Download page (WS-07, docs/plans/07-site.md, Download page):
// which release that is (WS-07.2) and the page's data once its release-manifest.json, its asset
// list and its SHA256SUMS agree (WS-07.1). Pure logic: the build step
// `scripts/fetch-shown-release.ts` reads the releases and writes the result for every page.
import {
  type ArchiveRecord,
  manifestFileName,
  parseSha256Sums,
  type ReleaseAssetFile,
  type ReleaseManifest,
  releaseAssetProblems,
  releaseTagProblem,
  sumsFileName,
} from "../../../scripts/release/release-assets";
import { compareVersions, parseVersion, type Version } from "../../../scripts/version";

/** One asset of a release as GitHub's Releases API answers it. */
export type GitHubReleaseAsset = {
  name: string;
  size: number;
  browser_download_url: string;
  /** `sha256:<hex>` on assets uploaded since 2025; missing or null on older ones. */
  digest?: string | null;
};

/** One release as GitHub's Releases API answers it (the fields the site reads). */
export type GitHubRelease = {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  published_at: string | null;
  html_url: string;
  assets: GitHubReleaseAsset[];
};

/** An archive the page lists: the manifest's record and the asset's download link. */
export type ShownArchive = ArchiveRecord & { downloadUrl: string };

/** Everything the Download page and the landing page read about the shown release. */
export type ShownRelease = {
  version: string;
  channel: "beta" | "stable";
  releaseDate: string;
  notesUrl: string;
  /** The manifest's `docker_image`, for example `ghcr.io/shibbirweb/dbtablesketch:beta`. */
  dockerImage: string;
  /** The tag part of `dockerImage`: `beta` or `latest`. */
  dockerTag: string;
  /** In the manifest's order. */
  archives: ShownArchive[];
  sha256SumsUrl: string;
};

/** The release's version from its tag (`v0.1.0-beta.1`), or null when the tag is not a release tag. */
function releaseVersionOf(release: GitHubRelease): Version | null {
  if (releaseTagProblem(release.tag_name) !== null) {
    return null;
  }
  return parseVersion(release.tag_name);
}

function hasManifest(release: GitHubRelease): boolean {
  return release.assets.some((asset) => asset.name === manifestFileName);
}

/** The newest release of the list by version, not by list order; null for an empty list. */
function newestRelease(
  candidates: { release: GitHubRelease; version: Version }[],
): GitHubRelease | null {
  const sorted = [...candidates].sort((left, right) =>
    compareVersions(right.version, left.version),
  );
  return sorted[0]?.release ?? null;
}

/**
 * WS-07.2: the newest stable release with a manifest, else the newest pre-release with one;
 * drafts never, and releases whose tag is not a release version never.
 */
export function pickShownRelease(releases: GitHubRelease[]): GitHubRelease | null {
  const candidates = releases.flatMap((release) => {
    const version = releaseVersionOf(release);
    if (release.draft || version === null || !hasManifest(release)) {
      return [];
    }
    return [{ release, version }];
  });
  const stableReleases = candidates.filter(
    (candidate) => !candidate.release.prerelease && candidate.version.beta === null,
  );
  return newestRelease(stableReleases) ?? newestRelease(candidates);
}

/** The hash in an asset's `sha256:<hex>` digest, or null when GitHub gave none. */
function digestHashOf(asset: GitHubReleaseAsset): string | null {
  const match = /^sha256:([0-9a-f]{64})$/.exec(asset.digest ?? "");
  return match?.[1] ?? null;
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * WS-07.1: the page's data, or every problem that must fail the build: the manifest's own checks
 * and every difference between the manifest, SHA256SUMS and the release's assets (DR-05's
 * `releaseAssetProblems`), and a manifest whose version is not the tag's.
 */
export function shownReleaseFrom({
  release,
  manifestText,
  sha256SumsText,
}: {
  release: GitHubRelease;
  manifestText: string;
  sha256SumsText: string;
}): { shownRelease: ShownRelease } | { problems: string[] } {
  let manifest: unknown;
  try {
    manifest = JSON.parse(manifestText);
  } catch (error) {
    return { problems: [`${manifestFileName} is not JSON: ${errorMessageOf(error)}`] };
  }

  const listedHashes = parseSha256Sums(sha256SumsText).hashes;
  // The site never downloads the archives, so an asset's SHA-256 is the digest GitHub computed
  // when that is given. Without a digest it is the hash SHA256SUMS lists, so for that asset only
  // the manifest's hash is compared with SHA256SUMS (and its name and size with the release's).
  const files: ReleaseAssetFile[] = release.assets.map((asset) => ({
    file_name: asset.name,
    size: asset.size,
    sha256: digestHashOf(asset) ?? listedHashes.get(asset.name) ?? "",
  }));
  const problems = releaseAssetProblems({ manifest, sha256Sums: sha256SumsText, files });

  const manifestVersion = (manifest as { version?: unknown } | null)?.version;
  const tagVersion = release.tag_name.replace(/^v/, "");
  if (typeof manifestVersion === "string" && manifestVersion !== tagVersion) {
    problems.push(
      `${manifestFileName} names version ${manifestVersion}, but the release's tag is ${release.tag_name}`,
    );
  }
  if (problems.length > 0) {
    return { problems };
  }

  const checked = manifest as ReleaseManifest;
  const downloadUrlOf = (fileName: string): string =>
    release.assets.find((asset) => asset.name === fileName)?.browser_download_url ?? "";
  return {
    shownRelease: {
      version: checked.version,
      channel: checked.channel,
      releaseDate: checked.release_date,
      notesUrl: release.html_url,
      dockerImage: checked.docker_image,
      dockerTag: checked.docker_image.slice(checked.docker_image.lastIndexOf(":") + 1),
      archives: checked.archives.map((record) => ({
        ...record,
        downloadUrl: downloadUrlOf(record.file_name),
      })),
      sha256SumsUrl: downloadUrlOf(sumsFileName),
    },
  };
}
