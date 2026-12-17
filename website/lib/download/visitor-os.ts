// WS-07.5: the visitor's OS group comes first among the binaries. The page is built with the
// manifest's order (`osGroups`), which stays without JavaScript or with an unknown browser; in the
// browser the binaries reorder once the OS is known. Pure logic, run in the browser.
import type { ArchiveOs, OsGroup } from "./download-commands";

/** What the browser tells about its computer: the user agent and, in Chromium, its platform. */
export type VisitorBrowser = {
  userAgent: string;
  /** `navigator.userAgentData.platform` where the browser has it: `macOS`, `Windows`, `Linux`. */
  platform?: string;
};

/** `x86` or `arm` from `getHighEntropyValues(["architecture"])` (Chromium only), else null. */
export type VisitorArchitecture = string | null;

// Android and iOS name Linux and Mac OS X in their user agents, but run none of the downloads, and
// neither does ChromeOS.
const systemsWithoutDownload = /Android|iPhone|iPad|iPod|CrOS|Chrome OS/i;

function osFromText(text: string): ArchiveOs | null {
  if (systemsWithoutDownload.test(text)) {
    return null;
  }
  if (/Windows/i.test(text)) {
    return "windows";
  }
  if (/Mac OS X|Macintosh|macOS/i.test(text)) {
    return "macos";
  }
  if (/Linux/i.test(text)) {
    return "linux";
  }
  return null;
}

/**
 * The visitor's OS, or null for a phone, a tablet, ChromeOS or an unknown browser. The user agent
 * decides (every browser sends one, with its OS family); the platform is read only when the user
 * agent names no OS.
 */
export function visitorOs({ userAgent, platform }: VisitorBrowser): ArchiveOs | null {
  if (systemsWithoutDownload.test(userAgent)) {
    return null;
  }
  return osFromText(userAgent) ?? osFromText(platform ?? "");
}

/**
 * The groups with the visitor's OS first; on macOS `aarch64` before `x86_64` unless the browser
 * reports an x86 CPU (macOS browsers say Intel in the user agent even on Apple silicon). An
 * unknown OS keeps the order.
 */
export function orderForVisitor(
  groups: OsGroup[],
  os: ArchiveOs | null,
  architecture: VisitorArchitecture,
): OsGroup[] {
  const visitorGroup = groups.find((group) => group.os === os);
  if (visitorGroup === undefined) {
    return groups;
  }
  const otherGroups = groups.filter((group) => group !== visitorGroup);
  if (visitorGroup.os !== "macos") {
    return [visitorGroup, ...otherGroups];
  }
  const firstArchitecture = architecture === "x86" ? "x86_64" : "aarch64";
  const archives = [
    ...visitorGroup.archives.filter((archive) => archive.architecture === firstArchitecture),
    ...visitorGroup.archives.filter((archive) => archive.architecture !== firstArchitecture),
  ];
  return [{ ...visitorGroup, archives }, ...otherGroups];
}
