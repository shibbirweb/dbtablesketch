import type { Metadata } from "next";

import { ReleaseSection } from "@/components/changelog/release-section";
import { repositoryUrl } from "@/lib/community-links";
import { loadChangelog } from "@/lib/changelog/load-changelog";
import { unreleasedVersion } from "@/lib/changelog/parse-changelog";

export const metadata: Metadata = {
  title: "Changelog",
  description: "What changed in each DBTableSketch release.",
};

/** The changelog, read from the repository's CHANGELOG.md when the site is built (WS-06). */
export default function ChangelogPage() {
  const releases = loadChangelog();
  const hasStableRelease = releases.some((release) => release.version !== unreleasedVersion);

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-12">
      <header className="grid gap-2">
        <h1 className="text-3xl font-bold">Changelog</h1>
        <p className="text-fd-muted-foreground">
          What changed in each release, newest first. Unreleased is what the newest beta holds; each
          stable release lists everything since the one before.
        </p>
      </header>
      {releases.map((release) => (
        <ReleaseSection key={release.version} release={release} />
      ))}
      {hasStableRelease ? null : (
        <p data-testid="changelog-empty">
          No release yet. Follow the development on{" "}
          <a className="underline" href={repositoryUrl}>
            GitHub
          </a>
          .
        </p>
      )}
    </div>
  );
}
