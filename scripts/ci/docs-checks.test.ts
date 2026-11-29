import { describe, expect, test } from "bun:test";

import { brokenLinks, headingAnchors, linkTargets } from "./links";
import { emDash, emDashLines, isChecked } from "./no-em-dash";

describe("em-dash check", () => {
  test("finds the lines with an em-dash", () => {
    expect(emDashLines("a.md", `fine\nnot ${emDash} fine\nfine`)).toEqual(["a.md:2"]);
    expect(emDashLines("a.md", "a - b, a -- b")).toEqual([]);
  });

  test("checks every tracked file except vendored third-party files", () => {
    expect(isChecked("docs/plans/README.md")).toBe(true);
    expect(isChecked("scripts/ci/no-em-dash.ts")).toBe(true);
    expect(isChecked("scripts/ci/schemas/dependabot-2.0.json")).toBe(false);
  });
});

describe("link check", () => {
  const files: Record<string, string> = {
    "docs/a.md": "# Title\n\n## Second part\n\n## Second part\n",
    "docs/b.md": "",
  };
  const read = (path: string) => files[path] ?? null;

  test("makes heading anchors like GitHub", () => {
    expect([...headingAnchors("# Hello, World!\n## 12 - Phase 0\n## A\n## A\n")]).toEqual([
      "hello-world",
      "12---phase-0",
      "a",
      "a-1",
    ]);
  });

  test("ignores links inside code", () => {
    expect(linkTargets("`[x](nope.md)`\n\n```\n[y](nope.md)\n```\n[z](yes.md)")).toEqual([
      "yes.md",
    ]);
  });

  test("accepts existing files, anchors and web links", () => {
    const markdown =
      "[a](a.md) [b](./b.md) [anchor](a.md#second-part-1) [self](#title) [web](https://x.y)";
    expect(brokenLinks("docs/a.md", `# Title\n${markdown}`, read)).toEqual([]);
  });

  test("reports missing files and missing anchors", () => {
    expect(brokenLinks("docs/b.md", "[x](missing.md) [y](a.md#nope)", read)).toEqual([
      "docs/b.md: missing.md (no such file)",
      "docs/b.md: a.md#nope (no heading for #nope)",
    ]);
  });
});
