import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BinariesSection } from "@/components/download/binaries-section";
import { DockerSection } from "@/components/download/docker-section";
import { InstallWithAi } from "@/components/download/install-with-ai";
import { loadShownRelease } from "@/lib/download/load-shown-release";

export const metadata: Metadata = {
  title: "Download",
  description: "Run DBTableSketch on your own machine: the Docker image or a single binary.",
};

/**
 * The Download page (WS-07): the shown release's Docker command, then its binaries, then the
 * Install with AI prompt (WS-07.7).
 */
export default function DownloadPage() {
  const release = loadShownRelease();
  // Without a release the build step `scripts/remove-download-page.ts` deletes what this
  // renders, so `/download/` answers the site's 404 (WS-07.1, D4 of the download-page plan).
  if (release === null) {
    notFound();
  }

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-10 px-4 py-12">
      <header className="grid gap-2" data-testid="download-header">
        <h1 className="flex flex-wrap items-center gap-3 text-3xl font-bold">
          Download DBTableSketch {release.version}
          {release.channel === "beta" ? (
            <span
              className="rounded-full border border-blueprint px-2.5 py-0.5 text-sm font-medium text-blueprint"
              data-testid="beta-label"
            >
              Beta
            </span>
          ) : null}
        </h1>
        <p className="text-fd-muted-foreground">
          Released <time dateTime={release.releaseDate}>{release.releaseDate}</time>.{" "}
          <a className="underline" href={release.notesUrl}>
            Release notes
          </a>
        </p>
      </header>
      <DockerSection release={release} />
      <BinariesSection release={release} />
      <InstallWithAi release={release} />
    </div>
  );
}
