"use client";

import { useEffect, useState } from "react";

import {
  extractAndStartCommands,
  formatFileSize,
  type OsGroup,
} from "@/lib/download/download-commands";
import { orderForVisitor, visitorOs } from "@/lib/download/visitor-os";

import { CommandBlock } from "./command-block";

/** The part of `navigator.userAgentData` the page reads (Chromium only, not in TypeScript's DOM). */
type UserAgentData = {
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }>;
};

/** `x86` or `arm` where the browser tells, else null. */
async function readArchitecture(userAgentData: UserAgentData | undefined): Promise<string | null> {
  try {
    const values = await userAgentData?.getHighEntropyValues?.(["architecture"]);
    return values?.architecture || null;
  } catch {
    return null;
  }
}

/**
 * WS-07.5: the OS groups as the build ordered them (the manifest's order, which the static HTML
 * and a page without JavaScript keep), then, once the page runs, the visitor's OS first.
 * `data-ordered-for` says the reordering ran and for which OS (`unknown` when none).
 */
export function OsFirstBinaries({ groups }: { groups: OsGroup[] }) {
  const [orderedGroups, setOrderedGroups] = useState(groups);
  const [orderedFor, setOrderedFor] = useState<string | undefined>(undefined);

  useEffect(() => {
    let isCurrent = true;
    const userAgentData = (navigator as Navigator & { userAgentData?: UserAgentData })
      .userAgentData;
    const os = visitorOs({ userAgent: navigator.userAgent, platform: userAgentData?.platform });
    void (async () => {
      const architecture = os === "macos" ? await readArchitecture(userAgentData) : null;
      if (!isCurrent) {
        return;
      }
      setOrderedGroups(orderForVisitor(groups, os, architecture));
      setOrderedFor(os ?? "unknown");
    })();
    return () => {
      isCurrent = false;
    };
  }, [groups]);

  return (
    <div className="grid gap-6" data-testid="os-groups" data-ordered-for={orderedFor}>
      {orderedGroups.map((group) => (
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
                data-architecture={archive.architecture}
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
    </div>
  );
}
