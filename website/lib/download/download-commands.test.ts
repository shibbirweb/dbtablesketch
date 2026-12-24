import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { fixtureReleaseSource, readShownRelease } from "../../scripts/fetch-shown-release";
import {
  checksumChecks,
  checksumCommand,
  dockerRunCommand,
  extractAndStartCommands,
  formatFileSize,
  osGroups,
  serverAddress,
} from "./download-commands";
import type { ShownRelease } from "./shown-release";

const fixtureFolder = join(import.meta.dir, "..", "..", "scripts", "fixtures", "releases");

async function betaRelease(): Promise<ShownRelease> {
  const result = await readShownRelease(
    fixtureReleaseSource(join(fixtureFolder, "beta-with-manifest.json")),
  );
  if (!("shownRelease" in result) || result.shownRelease === null) {
    throw new Error("The beta fixture has no shown release");
  }
  return result.shownRelease;
}

describe("download commands", () => {
  test("WS-03.4 the getting started page gives the Docker command and address the site shows", async () => {
    const gettingStartedPage = readFileSync(
      join(import.meta.dir, "..", "..", "..", "docs", "wiki", "getting-started.md"),
      "utf8",
    );
    expect(gettingStartedPage).toContain(`${dockerRunCommand(await betaRelease())}\n`);
    expect(gettingStartedPage).toContain(serverAddress);
  });

  test("WS-07.3 the Docker command runs the manifest's image tag with the data in a volume", async () => {
    const release = await betaRelease();
    expect(dockerRunCommand(release)).toBe(
      "docker run -d -p 8080:8080 -v dbtablesketch-data:/data ghcr.io/shibbirweb/dbtablesketch:beta",
    );
    expect(dockerRunCommand({ dockerImage: "ghcr.io/shibbirweb/dbtablesketch:latest" })).toEndWith(
      "ghcr.io/shibbirweb/dbtablesketch:latest",
    );
    expect(serverAddress).toBe("http://localhost:8080");
  });

  test("WS-07.4 the archives are grouped by OS in the manifest's order", async () => {
    const release = await betaRelease();
    const groups = osGroups(release.archives);
    expect(groups.map((group) => group.label)).toEqual(["Linux", "macOS", "Windows"]);
    expect(groups.map((group) => group.archives.length)).toEqual([2, 2, 1]);
    expect(groups.flatMap((group) => group.archives.map((archive) => archive.file_name))).toEqual(
      release.archives.map((archive) => archive.file_name),
    );
  });

  test("WS-07.4 each OS has its checksum check, Windows with its archive's name", async () => {
    const release = await betaRelease();
    const checks = checksumChecks(osGroups(release.archives));
    expect(checks.map((check) => check.command)).toEqual([
      "sha256sum -c SHA256SUMS --ignore-missing",
      "shasum -a 256 -c SHA256SUMS --ignore-missing",
      "(Get-FileHash .\\dbtablesketch-0.1.0-beta.1-x86_64-pc-windows-msvc.zip).Hash",
    ]);
    expect(checksumCommand("windows", "a.zip")).toBe("(Get-FileHash .\\a.zip).Hash");
    expect(checks.find((check) => check.os === "windows")?.explanation).toContain("SHA256SUMS");
  });

  test("WS-07.4 the commands unpack each archive and start its binary", () => {
    expect(
      extractAndStartCommands({ file_name: "dbtablesketch-0.1.0-x86_64-apple-darwin.tar.gz" }),
    ).toEqual(["tar -xzf dbtablesketch-0.1.0-x86_64-apple-darwin.tar.gz", "./dbtablesketch"]);
    expect(
      extractAndStartCommands({ file_name: "dbtablesketch-0.1.0-x86_64-pc-windows-msvc.zip" }),
    ).toEqual(["tar -xf dbtablesketch-0.1.0-x86_64-pc-windows-msvc.zip", ".\\dbtablesketch.exe"]);
  });

  test("WS-07.4 sizes read in KB and MB with one decimal", () => {
    expect(formatFileSize(9437184)).toBe("9.0 MB");
    expect(formatFileSize(11010048)).toBe("10.5 MB");
    expect(formatFileSize(1636)).toBe("1.6 KB");
    expect(formatFileSize(702)).toBe("702 bytes");
  });
});
