import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { docsSlugFromWikiFile, rewriteWikiLinks, syncDocs, websiteLinkTarget } from "./sync-docs";

describe("sync-docs", () => {
  test("docs paths come from wiki file names, index pages are their folder", () => {
    expect(docsSlugFromWikiFile("index.md")).toBe("");
    expect(docsSlugFromWikiFile("getting-started.md")).toBe("getting-started");
    expect(docsSlugFromWikiFile("guides/index.md")).toBe("guides");
    expect(docsSlugFromWikiFile("guides/canvas.md")).toBe("guides/canvas");
  });

  test("links between wiki pages become website paths relative to the page", () => {
    expect(websiteLinkTarget("index.md", "getting-started.md")).toBe("getting-started/");
    expect(websiteLinkTarget("index.md", "./getting-started.md#first-diagram")).toBe(
      "getting-started/#first-diagram",
    );
    expect(websiteLinkTarget("getting-started.md", "index.md")).toBe("../");
    expect(websiteLinkTarget("getting-started.md", "getting-started.md#top")).toBe("./#top");
    expect(websiteLinkTarget("guides/canvas.md", "../getting-started.md")).toBe(
      "../../getting-started/",
    );
    expect(websiteLinkTarget("guides/index.md", "canvas.md")).toBe("canvas/");
  });

  test("links leaving the wiki point at the file on GitHub, other links stay", () => {
    expect(websiteLinkTarget("index.md", "../../LICENSE")).toBe(
      "https://github.com/shibbirweb/dbtablesketch/blob/develop/LICENSE",
    );
    expect(websiteLinkTarget("index.md", "https://example.com/page.md")).toBe(
      "https://example.com/page.md",
    );
    expect(websiteLinkTarget("index.md", "#section")).toBe("#section");
    expect(websiteLinkTarget("index.md", "/absolute/")).toBe("/absolute/");
  });

  test("only links outside code blocks are rewritten", () => {
    const markdown = [
      "See [the guide](getting-started.md).",
      "```md",
      "[kept](getting-started.md)",
      "```",
    ].join("\n");
    expect(rewriteWikiLinks("index.md", markdown)).toBe(
      ["See [the guide](getting-started/).", "```md", "[kept](getting-started.md)", "```"].join(
        "\n",
      ),
    );
  });

  test("the copy replaces the content folder and keeps other files as they are", () => {
    const folder = mkdtempSync(join(tmpdir(), "sync-docs-"));
    try {
      const wikiFolder = join(folder, "wiki");
      const contentFolder = join(folder, "content");
      mkdirSync(join(wikiFolder, "guides"), { recursive: true });
      mkdirSync(contentFolder, { recursive: true });
      writeFileSync(join(contentFolder, "stale.md"), "old");
      writeFileSync(join(wikiFolder, "index.md"), "[Canvas](guides/canvas.md)");
      writeFileSync(join(wikiFolder, "guides", "canvas.md"), "# Canvas");
      writeFileSync(join(wikiFolder, "meta.json"), '{"pages":["index"]}');

      expect(syncDocs(wikiFolder, contentFolder)).toBe(3);
      expect(readFileSync(join(contentFolder, "index.md"), "utf8")).toBe(
        "[Canvas](guides/canvas/)",
      );
      expect(readFileSync(join(contentFolder, "meta.json"), "utf8")).toBe('{"pages":["index"]}');
      expect(() => readFileSync(join(contentFolder, "stale.md"))).toThrow();
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
