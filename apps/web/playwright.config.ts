// End-to-end tests against the built app, served under the GitHub Pages base path
// (12-phase-0.md, W8). Playwright runs on Node (.nvmrc); it does not support the Bun runtime.
import { defineConfig, devices } from "@playwright/test";

import { answeredStorageState } from "./tests/e2e/first-visit-answered";

export const basePath = "/dbtablesketch/app";
// Parallel worktrees each pass their own E2E_PORT, so no run tests another worktree's build.
const port = Number(process.env.E2E_PORT ?? 4173);
/** Where the app is served, for spec files that set their own storage state. */
export const appOrigin = `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  // Every test runs on its own page with no setup shared across a file, so tests of one file may
  // run in different workers; CI's shards then split by test, not by file (ci.yml, e2e).
  fullyParallel: true,
  // Two browsers at most on a laptop, so parallel worktrees do not overload it; CI uses its default.
  workers: process.env.CI ? undefined : 2,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["list"], ["junit", { outputFile: "test-results/e2e-junit.xml" }]]
    : "list",
  use: {
    baseURL: appOrigin,
    trace: "retain-on-failure",
    // The first-visit question (PG-11.4) is answered, so only the tests about it meet it.
    storageState: answeredStorageState(appOrigin),
  },
  // Two projects so CI can shard the slow pixel comparisons apart from the rest (ci.yml, e2e);
  // a run without --project runs both.
  projects: [
    {
      name: "app",
      testIgnore: /design-parity[\w-]*\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "parity",
      testMatch: /design-parity[\w-]*\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `bun run build && bun run preview -- --port ${port} --strictPort`,
    url: `http://localhost:${port}${basePath}/`,
    // The design preview's tests need a build that has it; the flag is set so they never depend
    // on the channel's default.
    env: { PUBLIC_BASE_PATH: basePath, PUBLIC_APP_CHANNEL: "dev", PUBLIC_DESIGN_PREVIEW: "true" },
    // Never reuse a server already on the port: it may be another worktree's build. A busy port
    // fails the run (--strictPort) instead.
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
