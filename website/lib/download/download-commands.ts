// Every command the site shows for running a release (WS-07.3, WS-07.4): the Docker command, the
// address to open, the checksum checks and the commands that unpack and start a binary. One
// source, so the Download page, the Install with AI prompt (WS-05.2) and the landing page's quick
// start (WS-07.9) show the same text. Pure logic.
import type { ShownArchive, ShownRelease } from "./shown-release";

export type ArchiveOs = ShownArchive["os"];

/** Where the server answers once it runs: its default port, 8080 (`config.rs`, SV-03 setup). */
export const serverAddress = "http://localhost:8080";

/** WS-07.3: runs the shown release's image with its data in a named volume. */
export function dockerRunCommand(release: Pick<ShownRelease, "dockerImage">): string {
  return `docker run -d -p 8080:8080 -v dbtablesketch-data:/data ${release.dockerImage}`;
}

export const osLabels: Record<ArchiveOs, string> = {
  macos: "macOS",
  windows: "Windows",
  linux: "Linux",
};

export type OsGroup = {
  os: ArchiveOs;
  label: string;
  archives: ShownArchive[];
};

/** The archives grouped by OS, the groups in the order the manifest first names each OS. */
export function osGroups(archives: ShownArchive[]): OsGroup[] {
  const groups: OsGroup[] = [];
  for (const archive of archives) {
    let group = groups.find((candidate) => candidate.os === archive.os);
    if (group === undefined) {
      group = { os: archive.os, label: osLabels[archive.os], archives: [] };
      groups.push(group);
    }
    group.archives.push(archive);
  }
  return groups;
}

/** `9.0 MB`, `512.0 KB`: one decimal, in units of 1024 as the release page counts them. */
export function formatFileSize(bytes: number): string {
  const units = ["bytes", "KB", "MB", "GB"];
  let size = bytes;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  if (unitIndex === 0) {
    return `${bytes} bytes`;
  }
  return `${size.toFixed(1)} ${units[unitIndex]}`;
}

/**
 * The command that checks a download against `SHA256SUMS` in the same folder. PowerShell has no
 * check mode, so on Windows it prints the file's hash to compare (`checksumExplanation`).
 */
export function checksumCommand(os: ArchiveOs, fileName: string): string {
  if (os === "macos") {
    return "shasum -a 256 -c SHA256SUMS --ignore-missing";
  }
  if (os === "linux") {
    return "sha256sum -c SHA256SUMS --ignore-missing";
  }
  return `(Get-FileHash .\\${fileName}).Hash`;
}

/** The sentence under a check command: what a good result looks like. */
export function checksumExplanation(os: ArchiveOs): string {
  if (os === "windows") {
    return "In PowerShell, in the download folder. Compare the hash it prints with the file's line in SHA256SUMS (the case does not matter).";
  }
  return "In the folder with the download and SHA256SUMS. It prints OK next to each file it checked.";
}

export type ChecksumCheck = {
  os: ArchiveOs;
  label: string;
  command: string;
  explanation: string;
};

/** One check per OS group, in the groups' order; Windows names its group's first archive. */
export function checksumChecks(groups: OsGroup[]): ChecksumCheck[] {
  return groups.map((group) => ({
    os: group.os,
    label: osLabels[group.os],
    command: checksumCommand(group.os, group.archives[0]?.file_name ?? ""),
    explanation: checksumExplanation(group.os),
  }));
}

/** The commands that unpack an archive and start its binary, in its folder (Windows 10 ships `tar`). */
export function extractAndStartCommands(archive: Pick<ShownArchive, "file_name">): string[] {
  if (archive.file_name.endsWith(".zip")) {
    return [`tar -xf ${archive.file_name}`, ".\\dbtablesketch.exe"];
  }
  return [`tar -xzf ${archive.file_name}`, "./dbtablesketch"];
}
