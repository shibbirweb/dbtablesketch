import { describe, expect, test } from "bun:test";

import { normalizeBasePath, pagesBuildSteps } from "./build-pages-site";

describe("build-pages-site", () => {
  test("base paths lose their trailing slash and the root is empty", () => {
    expect(normalizeBasePath("/dbtablesketch/")).toBe("/dbtablesketch");
    expect(normalizeBasePath("/dbtablesketch")).toBe("/dbtablesketch");
    expect(normalizeBasePath("/")).toBe("");
    expect(normalizeBasePath("")).toBe("");
    expect(() => normalizeBasePath("dbtablesketch")).toThrow('must start with "/"');
  });

  test("the website builds at the base path and the static mode app under /app", () => {
    expect(pagesBuildSteps("/dbtablesketch", "beta")).toEqual([
      { folder: "website", environment: { NEXT_PUBLIC_BASE_PATH: "/dbtablesketch" } },
      {
        folder: "apps/web",
        environment: {
          PUBLIC_BASE_PATH: "/dbtablesketch/app",
          PUBLIC_APP_MODE: "static",
          PUBLIC_APP_CHANNEL: "beta",
        },
      },
    ]);
  });
});
