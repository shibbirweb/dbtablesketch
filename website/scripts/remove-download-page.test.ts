import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { removeDownloadPageWithoutRelease } from "./remove-download-page";

const createdFolders: string[] = [];

afterEach(() => {
  for (const folder of createdFolders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** A built site with a /download/ page and the shown release file next to it. */
function builtSite(shownReleaseText: string): { siteFolder: string; releaseFilePath: string } {
  const folder = mkdtempSync(join(tmpdir(), "remove-download-page-"));
  createdFolders.push(folder);
  const siteFolder = join(folder, "out");
  mkdirSync(join(siteFolder, "download"), { recursive: true });
  writeFileSync(join(siteFolder, "download", "index.html"), "<h1>Download</h1>");
  writeFileSync(join(siteFolder, "index.html"), "<h1>Home</h1>");
  const releaseFilePath = join(folder, "shown-release.generated.json");
  writeFileSync(releaseFilePath, shownReleaseText);
  return { siteFolder, releaseFilePath };
}

describe("remove the download page", () => {
  test("WS-07.1 without a shown release the build has no /download/ page", () => {
    const site = builtSite("null\n");
    expect(removeDownloadPageWithoutRelease(site)).toBe(true);
    expect(existsSync(join(site.siteFolder, "download"))).toBe(false);
    expect(existsSync(join(site.siteFolder, "index.html"))).toBe(true);
  });

  test("WS-07.1 with a shown release the /download/ page stays", () => {
    const site = builtSite(`${JSON.stringify({ version: "0.1.0-beta.1" })}\n`);
    expect(removeDownloadPageWithoutRelease(site)).toBe(false);
    expect(existsSync(join(site.siteFolder, "download", "index.html"))).toBe(true);
  });
});
