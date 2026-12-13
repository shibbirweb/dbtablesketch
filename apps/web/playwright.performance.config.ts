// The canvas speed check (PF-01.4, PF-01.5): scripted pans on generated diagrams, against the
// built app like the end-to-end tests, with the budgets from performance-budgets.json. One
// browser at a time and Playwright tracing off: tracing snapshots the page on every pointer move
// and makes the canvas look far slower than it is (relationships slice, 2026-12-01).
import { defineConfig, devices } from "@playwright/test";

import { answeredStorageState } from "./tests/e2e/first-visit-answered";

import { basePath } from "./playwright.config";

const port = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
  testDir: "tests/performance",
  forbidOnly: Boolean(process.env.CI),
  workers: 1,
  retries: 0,
  timeout: 600_000,
  reporter: process.env.CI
    ? [["list"], ["junit", { outputFile: "test-results/performance-junit.xml" }]]
    : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "off",
    // The first-visit question (PG-11.4) is answered, so only the tests about it meet it.
    storageState: answeredStorageState(`http://localhost:${port}`),
    viewport: { width: 1600, height: 1000 },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1600, height: 1000 } },
    },
  ],
  webServer: {
    // Hidden source maps (#694): the scripts are byte for byte the shipped build (no map comment,
    // the same file names); the maps are uploaded with performance-results, to read traces.
    command: `bun run build --sourcemap hidden && bun run preview -- --port ${port} --strictPort`,
    url: `http://localhost:${port}${basePath}/`,
    env: { PUBLIC_BASE_PATH: basePath, PUBLIC_APP_CHANNEL: "dev" },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
