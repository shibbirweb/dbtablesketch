import { describe, expect, spyOn, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { ShownRelease } from "../lib/download/shown-release";
import { runFetchShownRelease } from "./fetch-shown-release";

const fixtureFolder = join(import.meta.dir, "fixtures", "releases");

/** Runs the step on a fixture into a file of its own; returns the exit code and what it wrote. */
async function runOnFixture(
  fixtureName: string,
): Promise<{ exitCode: number; written: ShownRelease | null }> {
  const folder = mkdtempSync(join(tmpdir(), "fetch-shown-release-"));
  try {
    const filePath = join(folder, "shown-release.generated.json");
    const exitCode = await runFetchShownRelease({
      filePath,
      fixturePath: join(fixtureFolder, fixtureName),
      token: "",
      apiUrl: "https://api.github.invalid",
      isCi: true,
    });
    const written = JSON.parse(readFileSync(filePath, "utf8")) as ShownRelease | null;
    return { exitCode, written };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe("fetch-shown-release", () => {
  test("WS-07.1 a beta with a matching manifest is written for the pages", async () => {
    const { exitCode, written } = await runOnFixture("beta-with-manifest.json");

    expect(exitCode).toBe(0);
    expect(written?.version).toBe("0.1.0-beta.1");
    expect(written?.dockerTag).toBe("beta");
    expect(written?.archives).toHaveLength(5);
  });

  test("WS-07.1 with no release the step writes null, so no page is made", async () => {
    const { exitCode, written } = await runOnFixture("no-releases.json");

    expect(exitCode).toBe(0);
    expect(written).toBeNull();
  });

  test("WS-07.2 a stable with a newer beta, a newer draft and a beta without a manifest writes the stable", async () => {
    const { exitCode, written } = await runOnFixture("stable-with-newer-beta.json");

    expect(exitCode).toBe(0);
    expect(written?.version).toBe("0.1.0");
    expect(written?.channel).toBe("stable");
    expect(written?.dockerTag).toBe("latest");
  });

  test("WS-07.1 a manifest naming an asset the release does not have fails the build with the problem", async () => {
    const printedErrors: string[] = [];
    const errorSpy = spyOn(console, "error").mockImplementation((...parts: unknown[]) => {
      printedErrors.push(parts.join(" "));
    });
    try {
      const { exitCode, written } = await runOnFixture("beta-missing-archive.json");

      expect(exitCode).toBe(1);
      expect(written).toBeNull();
      expect(printedErrors).toContain(
        "- v0.1.0-beta.1: dbtablesketch-0.1.0-beta.1-x86_64-pc-windows-msvc.zip is in the manifest but not in the release",
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  test("WS-07.1 the generated file is not committed", () => {
    const websiteFolder = join(import.meta.dir, "..");
    const ignoreCheck = spawnSync(
      "git",
      ["check-ignore", "--quiet", "lib/download/shown-release.generated.json"],
      { cwd: websiteFolder },
    );
    // Exit code 0: git ignores the path.
    expect(ignoreCheck.status).toBe(0);
  });
});
