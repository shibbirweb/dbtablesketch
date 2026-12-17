import {
  checksumChecks,
  extractAndStartCommands,
  formatFileSize,
  osGroups,
} from "@/lib/download/download-commands";
import type { ShownRelease } from "@/lib/download/shown-release";

import { CommandBlock } from "./command-block";

/**
 * WS-07.4: one entry per archive grouped by OS, each with its file name as the download link, its
 * size and its SHA-256, the commands that start it, then SHA256SUMS and each OS's check.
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
      {groups.map((group) => (
        <section
          key={group.os}
          aria-labelledby={`binaries-${group.os}`}
          className="grid gap-3"
          data-os={group.os}
        >
          <h3 id={`binaries-${group.os}`} className="text-lg font-medium">
            {group.label}
          </h3>
          <ul className="grid gap-3">
            {group.archives.map((archive) => (
              <li
                key={archive.file_name}
                className="grid gap-1 rounded-md border bg-fd-card p-3"
                data-testid="binary-archive"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <a
                    className="font-mono text-sm font-medium text-blueprint underline underline-offset-4 break-all"
                    href={archive.downloadUrl}
                  >
                    {archive.file_name}
                  </a>
                  <span className="text-sm text-fd-muted-foreground">
                    {archive.architecture}, {formatFileSize(archive.size)}
                  </span>
                </div>
                <p className="text-xs text-fd-muted-foreground">
                  SHA-256{" "}
                  <span className="font-mono break-all text-fd-foreground select-all">
                    {archive.sha256}
                  </span>
                </p>
              </li>
            ))}
          </ul>
          {group.archives.map((archive) => (
            <div key={archive.file_name} className="grid gap-1">
              <p className="text-sm text-fd-muted-foreground">
                Unpack <code>{archive.file_name}</code> and start the server:
              </p>
              <CommandBlock commands={extractAndStartCommands(archive)} />
            </div>
          ))}
        </section>
      ))}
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
