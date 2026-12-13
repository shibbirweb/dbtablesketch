// Playwright against the real `dbtablesketch` binary serving the app's server build (decision D2
// of docs/plans/tasks/server-accounts/). No webServer: every test starts its own binary on a free
// port with a fresh data folder (tests/server/server-fixture.ts), since setup changes an instance
// for good. Before a run, build the app with `bun run build:server` and the binary with
// `cargo build -p dbtablesketch-server --locked`; the debug binary reads apps/web/build from disk.
// Playwright runs on Node (.nvmrc); it does not support the Bun runtime.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/server",
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  // Two browsers at most on a laptop, as in playwright.config.ts; CI uses its default.
  workers: process.env.CI ? undefined : 2,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["list"], ["junit", { outputFile: "test-results/server-e2e-junit.xml" }]]
    : "list",
  use: {
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
