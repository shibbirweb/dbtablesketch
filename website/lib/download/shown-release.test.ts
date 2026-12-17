import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ReleasesFixture } from "../../scripts/fetch-shown-release";
import {
  type GitHubRelease,
  type GitHubReleaseAsset,
  pickShownRelease,
  shownReleaseFrom,
} from "./shown-release";

const fixtureFolder = join(import.meta.dir, "..", "..", "scripts", "fixtures", "releases");

function readFixture(fileName: string): ReleasesFixture {
  return JSON.parse(readFileSync(join(fixtureFolder, fileName), "utf8")) as ReleasesFixture;
}

/** A release with only the assets WS-07.2's choice looks at. */
function releaseTagged(
  tag: string,
  { isDraft = false, hasManifest = true }: { isDraft?: boolean; hasManifest?: boolean } = {},
): GitHubRelease {
  const assets: GitHubReleaseAsset[] = hasManifest
    ? [
        {
          name: "release-manifest.json",
          size: 1,
          browser_download_url: `https://example.test/${tag}/release-manifest.json`,
        },
      ]
    : [];
  return {
    tag_name: tag,
    draft: isDraft,
    prerelease: tag.includes("-beta."),
    published_at: isDraft ? null : "2026-12-20T10:00:00Z",
    html_url: `https://example.test/releases/tag/${tag}`,
    assets,
  };
}

/** The beta fixture's release with the texts of its manifest and SHA256SUMS. */
function betaRelease(): { release: GitHubRelease; manifestText: string; sha256SumsText: string } {
  const fixture = readFixture("beta-with-manifest.json");
  const [release] = fixture.releases;
  if (release === undefined) {
    throw new Error("beta-with-manifest.json has no release");
  }
  const textOf = (name: string): string => {
    const asset = release.assets.find((candidate) => candidate.name === name);
    return fixture.assetTexts[asset?.browser_download_url ?? ""] ?? "";
  };
  return {
    release,
    manifestText: textOf("release-manifest.json"),
    sha256SumsText: textOf("SHA256SUMS"),
  };
}

describe("pickShownRelease", () => {
  test("WS-07.2 with only pre-releases the newest one with a manifest is shown", () => {
    const releases = [
      releaseTagged("v0.1.0-beta.1"),
      releaseTagged("v0.1.0-beta.3", { hasManifest: false }),
      releaseTagged("v0.1.0-beta.2"),
    ];

    expect(pickShownRelease(releases)?.tag_name).toBe("v0.1.0-beta.2");
  });

  test("WS-07.2 newest is by version, not by the list's order", () => {
    const releases = [releaseTagged("v0.1.0-beta.9"), releaseTagged("v0.1.0-beta.10")];

    expect(pickShownRelease(releases)?.tag_name).toBe("v0.1.0-beta.10");
  });

  test("WS-07.2 a stable with a newer beta shows the stable", () => {
    const releases = [
      releaseTagged("v0.2.0-beta.1"),
      releaseTagged("v0.1.0"),
      releaseTagged("v0.1.0-beta.4"),
    ];

    expect(pickShownRelease(releases)?.tag_name).toBe("v0.1.0");
  });

  test("WS-07.2 a stable without a manifest is skipped", () => {
    const releases = [
      releaseTagged("v0.1.0", { hasManifest: false }),
      releaseTagged("v0.1.0-beta.1"),
    ];

    expect(pickShownRelease(releases)?.tag_name).toBe("v0.1.0-beta.1");
  });

  test("WS-07.2 drafts are never shown, even when newest", () => {
    const releases = [
      releaseTagged("v0.3.0", { isDraft: true }),
      releaseTagged("v0.2.0-beta.1", { isDraft: true }),
      releaseTagged("v0.1.0-beta.1"),
    ];

    expect(pickShownRelease(releases)?.tag_name).toBe("v0.1.0-beta.1");
    expect(pickShownRelease([releaseTagged("v0.1.0", { isDraft: true })])).toBeNull();
  });

  test("WS-07.2 no releases, or none with a release tag, show nothing", () => {
    expect(pickShownRelease([])).toBeNull();
    expect(pickShownRelease([releaseTagged("nightly"), releaseTagged("v1.0")])).toBeNull();
  });
});

describe("shownReleaseFrom", () => {
  test("WS-07.1 a matching release gives the page's data, every name from the manifest", () => {
    const { release, manifestText, sha256SumsText } = betaRelease();
    const manifest = JSON.parse(manifestText) as {
      archives: { file_name: string; size: number; sha256: string }[];
    };

    const result = shownReleaseFrom({ release, manifestText, sha256SumsText });

    if (!("shownRelease" in result)) {
      throw new Error(`Unexpected problems: ${result.problems.join("; ")}`);
    }
    const { shownRelease } = result;
    expect(shownRelease.version).toBe("0.1.0-beta.1");
    expect(shownRelease.channel).toBe("beta");
    expect(shownRelease.dockerImage).toBe("ghcr.io/shibbirweb/dbtablesketch:beta");
    expect(shownRelease.dockerTag).toBe("beta");
    expect(shownRelease.releaseDate).toBe("2026-12-20");
    expect(shownRelease.notesUrl).toBe(release.html_url);
    expect(shownRelease.archives.map((archive) => archive.file_name)).toEqual(
      manifest.archives.map((record) => record.file_name),
    );
    for (const archive of shownRelease.archives) {
      const asset = release.assets.find((candidate) => candidate.name === archive.file_name);
      expect(archive.downloadUrl).toBe(asset?.browser_download_url ?? "missing");
    }
    expect(shownRelease.sha256SumsUrl).toBe(
      release.assets.find((asset) => asset.name === "SHA256SUMS")?.browser_download_url ??
        "missing",
    );
  });

  test("WS-07.1 assets without GitHub's digest are checked against SHA256SUMS", () => {
    const { release, manifestText, sha256SumsText } = betaRelease();
    const withoutDigests = {
      ...release,
      assets: release.assets.map((asset) => ({ ...asset, digest: null })),
    };

    const result = shownReleaseFrom({ release: withoutDigests, manifestText, sha256SumsText });

    expect("shownRelease" in result).toBe(true);
  });

  test("WS-07.1 the manifest naming an asset the release does not have is a problem naming it", () => {
    const { release, manifestText, sha256SumsText } = betaRelease();
    const missingName = "dbtablesketch-0.1.0-beta.1-x86_64-pc-windows-msvc.zip";
    const withoutWindows = {
      ...release,
      assets: release.assets.filter((asset) => asset.name !== missingName),
    };

    const result = shownReleaseFrom({ release: withoutWindows, manifestText, sha256SumsText });

    expect("problems" in result ? result.problems : []).toContain(
      `${missingName} is in the manifest but not in the release`,
    );
  });

  test("WS-07.1 a hash that differs from SHA256SUMS is a problem naming the file", () => {
    const { release, manifestText, sha256SumsText } = betaRelease();
    const changedName = "dbtablesketch-0.1.0-beta.1-aarch64-apple-darwin.tar.gz";
    const manifest = JSON.parse(manifestText) as {
      archives: { file_name: string; sha256: string }[];
    };
    for (const record of manifest.archives) {
      if (record.file_name === changedName) {
        record.sha256 = "0".repeat(64);
      }
    }

    const result = shownReleaseFrom({
      release,
      manifestText: JSON.stringify(manifest),
      sha256SumsText,
    });

    expect("problems" in result ? result.problems : []).toContain(
      `${changedName} has another SHA-256 in the manifest than in SHA256SUMS`,
    );
  });

  test("WS-07.1 an asset whose digest differs from SHA256SUMS is a problem naming the file", () => {
    const { release, manifestText, sha256SumsText } = betaRelease();
    const changedName = "dbtablesketch-0.1.0-beta.1-x86_64-unknown-linux-musl.tar.gz";
    const changedRelease = {
      ...release,
      assets: release.assets.map((asset) =>
        asset.name === changedName ? { ...asset, digest: `sha256:${"1".repeat(64)}` } : asset,
      ),
    };

    const result = shownReleaseFrom({ release: changedRelease, manifestText, sha256SumsText });

    expect("problems" in result ? result.problems : []).toContain(
      `${changedName}'s SHA-256 in the release differs from SHA256SUMS`,
    );
  });

  test("WS-07.1 a manifest that is not JSON, or names another version, is a problem", () => {
    const { release, manifestText, sha256SumsText } = betaRelease();

    const notJson = shownReleaseFrom({ release, manifestText: "{", sha256SumsText });
    const otherTag = shownReleaseFrom({
      release: { ...release, tag_name: "v0.1.0-beta.2" },
      manifestText,
      sha256SumsText,
    });

    expect("problems" in notJson ? notJson.problems[0] : "").toStartWith(
      "release-manifest.json is not JSON",
    );
    expect("problems" in otherTag ? otherTag.problems : []).toContain(
      "release-manifest.json names version 0.1.0-beta.1, but the release's tag is v0.1.0-beta.2",
    );
  });
});
