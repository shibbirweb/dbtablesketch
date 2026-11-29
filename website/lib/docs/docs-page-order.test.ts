import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { docsPageOrder, pagesMissingFromSidebar, sidebarLinkOrder } from "./docs-page-order";

const repositoryWikiFolder = join(import.meta.dir, "..", "..", "..", "docs", "wiki");

function withWikiFolder(files: Record<string, string>, check: (wikiFolder: string) => void) {
  const folder = mkdtempSync(join(tmpdir(), "docs-page-order-"));
  try {
    for (const [path, content] of Object.entries(files)) {
      const filePath = join(folder, path);
      mkdirSync(join(filePath, ".."), { recursive: true });
      writeFileSync(filePath, content);
    }
    check(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe("docs page order", () => {
  test("WS-03.2 pages follow meta.json, folders in place, separators and links skipped", () => {
    withWikiFolder(
      {
        "meta.json": JSON.stringify({
          pages: ["index", "---Using the editor---", "editor", "[Changelog](/changelog)", "faq"],
        }),
        "index.md": "",
        "faq.md": "",
        "editor/meta.json": JSON.stringify({ title: "Editor", pages: ["index", "canvas"] }),
        "editor/index.md": "",
        "editor/canvas.md": "",
      },
      (wikiFolder) => {
        expect(docsPageOrder(wikiFolder)).toEqual([
          "/docs/",
          "/docs/editor/",
          "/docs/editor/canvas/",
          "/docs/faq/",
        ]);
        expect(sidebarLinkOrder(wikiFolder)).toEqual([
          "/docs/",
          "/docs/editor/",
          "/docs/editor/canvas/",
          "/changelog/",
          "/docs/faq/",
        ]);
        expect(pagesMissingFromSidebar(wikiFolder)).toEqual([]);
      },
    );
  });

  test("a page no meta.json lists is reported as missing from the sidebar", () => {
    withWikiFolder(
      {
        "meta.json": JSON.stringify({ pages: ["index"] }),
        "index.md": "",
        "saving.md": "",
      },
      (wikiFolder) => {
        expect(pagesMissingFromSidebar(wikiFolder)).toEqual(["/docs/saving/"]);
      },
    );
  });

  test("a meta.json entry with no page or folder behind it is an error", () => {
    withWikiFolder(
      { "meta.json": JSON.stringify({ pages: ["index", "nowhere"] }), "index.md": "" },
      (wikiFolder) => {
        expect(() => docsPageOrder(wikiFolder)).toThrow(/"nowhere"/);
      },
    );
  });

  test("WS-03.2 every page in docs/wiki is in the sidebar", () => {
    expect(docsPageOrder(repositoryWikiFolder)[0]).toBe("/docs/");
    expect(pagesMissingFromSidebar(repositoryWikiFolder)).toEqual([]);
  });
});
