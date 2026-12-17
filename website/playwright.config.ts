// End-to-end tests of the whole GitHub Pages site (12-phase-0.md, W9): the website and the app
// at /app/, under the Pages base path. By default they build the site with
// scripts/build-pages-site.ts and serve it the way Pages does; with SITE_URL they test the live
// site instead (the deploy job sets it after each deploy). Playwright runs on Node (.nvmrc).
import { defineConfig, devices } from "@playwright/test";

import { answeredStorageState } from "../apps/web/tests/e2e/first-visit-answered";

// Parallel worktrees each pass their own E2E_PORT, so no run tests another worktree's build.
const port = Number(process.env.E2E_PORT ?? 4174);
const liveSiteUrl = process.env.SITE_URL;
const siteUrl = new URL(liveSiteUrl ?? `http://127.0.0.1:${port}/dbtablesketch/`);

/** The site's base path, without a trailing slash: "/dbtablesketch". */
export const basePath = siteUrl.pathname.replace(/\/+$/, "");

/** The site's origin: "http://127.0.0.1:4174" locally, the Pages host with SITE_URL. */
export const siteOrigin = siteUrl.origin;

// D2 of the download-page plan: website-only builds from fixture releases, each served on its own
// port and tested by its own project (scripts/build-fixture-sites.ts). A test tagged
// `@with-release` or `@without-release` runs only on that build; an untagged one runs on both.
// The live site has no fixture builds, so with SITE_URL these projects are left out.
const fixtureSpecs = /(download-page|install-with-ai|landing-self-host)\.spec\.ts$/;
const fixtureSites = [
  {
    name: "with-release",
    folder: "out-with-release",
    port: port + 1,
    skippedTag: /@without-release/,
  },
  {
    name: "without-release",
    folder: "out-without-release",
    port: port + 2,
    skippedTag: /@with-release/,
  },
];

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  // Two browsers at most on a laptop, so parallel worktrees do not overload it; CI uses its default.
  workers: process.env.CI ? undefined : 2,
  retries: process.env.CI ? 1 : 0,
  // On CI the JUnit file's name places it in the website suite of scripts/acceptance.ts, as
  // performance-junit.xml does for the app's performance suite.
  reporter: process.env.CI
    ? [["list"], ["junit", { outputFile: "test-results/website-junit.xml" }]]
    : "list",
  use: {
    baseURL: siteUrl.origin,
    trace: "retain-on-failure",
    // The app's first-visit question (PG-11.4) is answered, so it never covers the app's pages.
    storageState: answeredStorageState(siteUrl.origin),
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: [/lighthouse\.spec\.ts$/, fixtureSpecs],
    },
    // WS-10.3 runs alone after every other test, so no other browser shares the CPU (D3).
    {
      name: "lighthouse",
      testMatch: /lighthouse\.spec\.ts$/,
      dependencies: ["chromium"],
    },
    ...(liveSiteUrl
      ? []
      : fixtureSites.map((fixtureSite) => ({
          name: fixtureSite.name,
          testMatch: fixtureSpecs,
          grepInvert: fixtureSite.skippedTag,
          use: { ...devices["Desktop Chrome"], baseURL: `http://127.0.0.1:${fixtureSite.port}` },
        }))),
  ],
  webServer: liveSiteUrl
    ? undefined
    : [
        {
          // The fixture sites first: every website build writes into the same .next and out.
          command: `bun scripts/build-fixture-sites.ts && bun ../scripts/build-pages-site.ts && bun scripts/serve-pages-site.ts out ${port} ${basePath}`,
          url: `${siteUrl.origin}${basePath}/`,
          env: { PAGES_BASE_PATH: basePath },
          // Never reuse a server already on the port: it may be another worktree's build.
          reuseExistingServer: false,
          timeout: 420_000,
        },
        ...fixtureSites.map((fixtureSite) => ({
          command: `bun scripts/serve-pages-site.ts ${fixtureSite.folder} ${fixtureSite.port} ${basePath}`,
          url: `http://127.0.0.1:${fixtureSite.port}${basePath}/`,
          reuseExistingServer: false,
          timeout: 420_000,
        })),
      ],
});
