import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";

import { fixtureReleaseSource, readShownRelease } from "./fetch-shown-release";
import { fixtureSiteBuilds } from "./build-fixture-sites";

const fixtureFolder = join(import.meta.dir, "fixtures", "releases");

describe("fixture site builds", () => {
  test("WS-07.1 one build shows a release and one shows none, each in its own folder", async () => {
    const shownVersions: Record<string, string | null> = {};
    for (const build of fixtureSiteBuilds) {
      const fixturePath = join(fixtureFolder, build.fixtureFileName);
      expect(existsSync(fixturePath)).toBe(true);
      const result = await readShownRelease(fixtureReleaseSource(fixturePath));
      expect("shownRelease" in result).toBe(true);
      shownVersions[build.projectName] =
        "shownRelease" in result ? (result.shownRelease?.version ?? null) : null;
    }
    expect(shownVersions).toEqual({ "with-release": "0.1.0-beta.1", "without-release": null });

    const folderNames = fixtureSiteBuilds.map((build) => build.siteFolderName);
    expect(new Set(folderNames).size).toBe(folderNames.length);
    expect(folderNames).not.toContain("out");
  });
});
