import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { syncDocs } from "./sync-docs";

describe("sync-docs", () => {
  test("WS-03.1 the copy replaces the content folder with the wiki folder", () => {
    const folder = mkdtempSync(join(tmpdir(), "sync-docs-"));
    try {
      const wikiFolder = join(folder, "wiki");
      const contentFolder = join(folder, "content");
      mkdirSync(join(wikiFolder, "guides"), { recursive: true });
      mkdirSync(contentFolder, { recursive: true });
      writeFileSync(join(contentFolder, "stale.md"), "old");
      writeFileSync(join(wikiFolder, "index.md"), "[Canvas](guides/canvas.md)");
      writeFileSync(join(wikiFolder, "guides", "canvas.md"), "Canvas");

      syncDocs(wikiFolder, contentFolder);

      expect(readFileSync(join(contentFolder, "index.md"), "utf8")).toBe(
        "[Canvas](guides/canvas.md)",
      );
      expect(readFileSync(join(contentFolder, "guides", "canvas.md"), "utf8")).toBe("Canvas");
      expect(() => readFileSync(join(contentFolder, "stale.md"))).toThrow();
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  test("WS-03.1 the copied content folder is not committed", () => {
    const websiteFolder = join(import.meta.dir, "..");
    const ignoreCheck = spawnSync("git", ["check-ignore", "--quiet", "content/docs/index.md"], {
      cwd: websiteFolder,
    });
    // Exit code 0: git ignores the path.
    expect(ignoreCheck.status).toBe(0);
    const trackedFiles = spawnSync("git", ["ls-files", "content"], {
      cwd: websiteFolder,
      encoding: "utf8",
    });
    expect(trackedFiles.stdout.trim()).toBe("");
  });
});
