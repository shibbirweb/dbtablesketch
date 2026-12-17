import { checksumChecks, osGroups } from "@/lib/download/download-commands";
import type { ShownRelease } from "@/lib/download/shown-release";

import { CommandBlock } from "./command-block";
import { OsFirstBinaries } from "./os-first-binaries";

/**
 * WS-07.4: one entry per archive grouped by OS, each with its file name as the download link, its
 * size and its SHA-256, the commands that start it (the visitor's OS first, WS-07.5), then
 * SHA256SUMS and each OS's check.
 */
export function BinariesSection({ release }: { release: ShownRelease }) {
  const groups = osGroups(release.archives);
  return (
    <section aria-labelledby="binaries-heading" className="grid gap-6" data-testid="binaries">
      <div className="grid gap-2">
        <h2 id="binaries-heading" className="text-xl font-semibold">
          Binaries
        </h2>
        <p className="text-fd-muted-foreground">
          One file to download and run, no install. It keeps its data in a <code>data</code> folder
          where you start it.
        </p>
      </div>
      <OsFirstBinaries groups={groups} />
      <section aria-labelledby="checksums-heading" className="grid gap-3">
        <h3 id="checksums-heading" className="text-lg font-medium">
          Check a download
        </h3>
        <p>
          Download{" "}
          <a
            className="font-mono font-medium text-blueprint underline underline-offset-4"
            href={release.sha256SumsUrl}
          >
            SHA256SUMS
          </a>{" "}
          next to the archive, then check it:
        </p>
        {checksumChecks(groups).map((check) => (
          <div key={check.os} className="grid gap-1" data-checksum-os={check.os}>
            <p className="text-sm font-medium">{check.label}</p>
            <CommandBlock commands={[check.command]} />
            <p className="text-sm text-fd-muted-foreground">{check.explanation}</p>
          </div>
        ))}
      </section>
    </section>
  );
}
