// SPIKE-01 (#305): the canvas measurements, kept apart from the end-to-end tests. One worker,
// so runs do not disturb each other's numbers. Run one project at a time:
//   nvm use && SPIKE_SUITE=main bunx playwright test -c playwright.spike.config.ts --project=headless
// Projects: `headless` (Playwright's headless Chromium, what CI runs), `headless-no-gpu` (the same
// with the GPU off, closest to a CI runner) and `chrome-headed` (the installed Google Chrome in a
// window at device pixel ratio 2, the real browser on this laptop).
import { defineConfig } from "@playwright/test";

const port = 4174;

export default defineConfig({
  testDir: "tests/spike",
  workers: 1,
  timeout: 30 * 60_000,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${port}`,
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    { name: "headless", use: { browserName: "chromium" } },
    {
      name: "headless-no-gpu",
      use: { browserName: "chromium", launchOptions: { args: ["--disable-gpu"] } },
    },
    {
      name: "chrome-headed",
      use: { browserName: "chromium", channel: "chrome", headless: false, deviceScaleFactor: 2 },
    },
  ],
  webServer: {
    command: `bun run build && bun run preview -- --port ${port} --strictPort`,
    url: `http://localhost:${port}/`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
