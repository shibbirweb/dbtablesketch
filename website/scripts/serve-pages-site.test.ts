import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type PagesResponse, resolvePagesRequest } from "./serve-pages-site";

let siteFolder = "";

beforeAll(() => {
  siteFolder = mkdtempSync(join(tmpdir(), "pages-site-"));
  mkdirSync(join(siteFolder, "docs"), { recursive: true });
  mkdirSync(join(siteFolder, "app"), { recursive: true });
  writeFileSync(join(siteFolder, "index.html"), "home");
  writeFileSync(join(siteFolder, "404.html"), "not found");
  writeFileSync(join(siteFolder, "docs", "index.html"), "docs");
  writeFileSync(join(siteFolder, "app", "index.html"), "app");
  writeFileSync(join(siteFolder, "about.html"), "about");
});

afterAll(() => {
  rmSync(siteFolder, { recursive: true, force: true });
});

describe("serve-pages-site", () => {
  test("folders serve their index.html and redirect without a trailing slash", () => {
    expect(resolvePagesRequest(siteFolder, "/base", "/base/")).toEqual({
      kind: "file",
      filePath: join(siteFolder, "index.html"),
      status: 200,
    });
    expect(resolvePagesRequest(siteFolder, "/base", "/base/docs")).toEqual({
      kind: "redirect",
      location: "/base/docs/",
    });
  });

  test("a name serves name.html, as on Pages", () => {
    expect(resolvePagesRequest(siteFolder, "/base", "/base/about")).toEqual({
      kind: "file",
      filePath: join(siteFolder, "about.html"),
      status: 200,
    });
  });

  test("missing paths, paths outside the base and escapes get the root 404.html", () => {
    const notFound: PagesResponse = {
      kind: "file",
      filePath: join(siteFolder, "404.html"),
      status: 404,
    };
    expect(resolvePagesRequest(siteFolder, "/base", "/base/app/d/abc")).toEqual(notFound);
    expect(resolvePagesRequest(siteFolder, "/base", "/other/")).toEqual(notFound);
    expect(resolvePagesRequest(siteFolder, "/base", "/base/../secret")).toEqual(notFound);
  });
});
