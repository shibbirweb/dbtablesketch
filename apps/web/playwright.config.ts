// End-to-end tests against the built app, served under the GitHub Pages base path
// (12-phase-0.md, W8). Playwright runs on Node (.nvmrc); it does not support the Bun runtime.
import { defineConfig, devices } from "@playwright/test";

export const basePath = "/dbtablesketch/app";
const port = 4173;

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  // Two browsers at most on a laptop, so parallel worktrees do not overload it; CI uses its default.
  workers: process.env.CI ? undefined : 2,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [["list"], ["junit", { outputFile: "test-results/e2e-junit.xml" }]]
    : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `bun run build && bun run preview -- --port ${port} --strictPort`,
    url: `http://localhost:${port}${basePath}/`,
    env: { PUBLIC_BASE_PATH: basePath, PUBLIC_APP_CHANNEL: "dev" },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
