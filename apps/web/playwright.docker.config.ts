// The smoke spec against the running Docker image (SV-02.6, docs/plans/tasks/docker-image/).
// No webServer and no binary: docker.yml starts the image with only a port and a volume and the
// spec visits it at DBTABLESKETCH_IMAGE_URL (default http://127.0.0.1:8080). Its one test sets the
// instance up for good, so it runs once, in one worker, with no retry: a second try would find
// the admin already set up. Playwright runs on Node (.nvmrc); it does not support the Bun runtime.
import { defineConfig, devices } from "@playwright/test";

import { answeredStorageState } from "./tests/e2e/first-visit-answered";

/** Where the running image answers. */
const imageOrigin = process.env.DBTABLESKETCH_IMAGE_URL ?? "http://127.0.0.1:8080";

export default defineConfig({
  testDir: "tests/docker",
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: process.env.CI
    ? [["list"], ["junit", { outputFile: "test-results/docker-smoke-junit.xml" }]]
    : "list",
  use: {
    baseURL: imageOrigin,
    trace: "retain-on-failure",
    // The first-visit question (PG-11.4) is answered, as in server-fixture.ts.
    storageState: answeredStorageState(imageOrigin),
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
