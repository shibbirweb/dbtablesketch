// Smoke tests of the app's server build served by the real binary (SV-01's criteria, repeated
// with the real app instead of the binary tests' check for index.html). Each test starts its own
// fresh server (server-fixture.ts).
import type { Page, Response } from "@playwright/test";

import { expect, test } from "./server-fixture";

/** Collects every answer the page gets for the app's own files (`/_app/`). */
function collectAppFileAnswers(page: Page): Response[] {
  const answers: Response[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.startsWith("/_app/")) {
      answers.push(response);
    }
  });
  return answers;
}

test("SV-01.8 a fresh server redirects / to /setup and serves the app's page there", async ({
  page,
  request,
}) => {
  const redirect = await request.get("/", { maxRedirects: 0 });
  expect(redirect.status()).toBe(303);
  expect(redirect.headers().location).toBe("/setup");

  const appFileAnswers = collectAppFileAnswers(page);
  const pageAnswer = await page.goto("/");
  expect(new URL(page.url()).pathname).toBe("/setup");
  expect(pageAnswer?.status()).toBe(200);
  expect(pageAnswer?.headers()["content-type"]).toBe("text/html; charset=utf-8");
  // The app's shell (src/app.html), not the 503 of a binary without the app.
  expect(await pageAnswer?.text()).toContain("<title>DBTableSketch</title>");
  await page.waitForLoadState("networkidle");
  // The build is served from `/`: its scripts and styles load from the server.
  expect(appFileAnswers.length).toBeGreaterThan(0);
  for (const answer of appFileAnswers) {
    expect(answer.status(), answer.url()).toBe(200);
  }
});

test("SV-01.1 the app and /api/health answer on the server's one address", async ({
  page,
  request,
  server,
}) => {
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(health.headers()["content-type"]).toBe("application/json");
  expect(await health.json()).toMatchObject({ status: "ok" });

  const appFileAnswers = collectAppFileAnswers(page);
  const pageAnswer = await page.goto("/setup");
  expect(pageAnswer?.status()).toBe(200);
  expect(new URL(page.url()).origin).toBe(server.origin);
  await page.waitForLoadState("networkidle");
  expect(appFileAnswers.length).toBeGreaterThan(0);
  for (const answer of appFileAnswers) {
    expect(new URL(answer.url()).origin, answer.url()).toBe(server.origin);
    expect(answer.status(), answer.url()).toBe(200);
  }
});
