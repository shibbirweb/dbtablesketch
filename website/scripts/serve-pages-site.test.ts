import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { gunzipSync } from "node:zlib";

import {
  acceptsGzip,
  type PagesResponse,
  pagesFileResponse,
  resolvePagesRequest,
} from "./serve-pages-site";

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
  writeFileSync(join(siteFolder, "picture.webp"), "not text");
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

  test("text files are sent gzipped when the browser accepts gzip, as on Pages (D9)", async () => {
    const homePage = join(siteFolder, "index.html");
    const gzipped = await pagesFileResponse(homePage, 200, "gzip, deflate, br");
    expect(gzipped.status).toBe(200);
    expect(gzipped.headers.get("Content-Encoding")).toBe("gzip");
    expect(gzipped.headers.get("Vary")).toBe("Accept-Encoding");
    expect(gzipped.headers.get("Content-Type")).toStartWith("text/html");
    expect(gunzipSync(new Uint8Array(await gzipped.arrayBuffer())).toString()).toBe("home");

    const notFoundPage = await pagesFileResponse(join(siteFolder, "404.html"), 404, "gzip");
    expect(notFoundPage.status).toBe(404);
    expect(notFoundPage.headers.get("Content-Encoding")).toBe("gzip");
  });

  test("files go out as they are without gzip in Accept-Encoding, and images always", async () => {
    const homePage = join(siteFolder, "index.html");
    for (const acceptEncoding of [null, "br", "gzip;q=0"]) {
      const plain = await pagesFileResponse(homePage, 200, acceptEncoding);
      expect(plain.headers.get("Content-Encoding")).toBeNull();
      expect(plain.headers.get("Vary")).toBe("Accept-Encoding");
      expect(await plain.text()).toBe("home");
    }

    const picture = await pagesFileResponse(join(siteFolder, "picture.webp"), 200, "gzip");
    expect(picture.headers.get("Content-Encoding")).toBeNull();
    expect(await picture.text()).toBe("not text");
  });

  test("acceptsGzip reads the header's names and quality values", () => {
    expect(acceptsGzip("gzip")).toBe(true);
    expect(acceptsGzip("deflate, gzip;q=0.5")).toBe(true);
    expect(acceptsGzip("*")).toBe(true);
    expect(acceptsGzip("gzip;q=0")).toBe(false);
    expect(acceptsGzip("br, deflate")).toBe(false);
    expect(acceptsGzip(null)).toBe(false);
  });
});
