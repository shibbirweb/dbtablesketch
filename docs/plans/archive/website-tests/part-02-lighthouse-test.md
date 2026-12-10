# Part 2: Lighthouse test

## Goal

A Playwright test named WS-10.3 runs Lighthouse on the landing page and checks performance, accessibility, best practices and SEO are each at least 90, in a Playwright project that runs after the other website tests. The scores CI measures go into Handoff. Making the page meet a budget it misses is part 3.

## Read first

- `README.md` (rules, D2 and D3).
- `docs/plans/acceptance/08-distribution-website.md` line 104 (WS-10.3).
- `website/playwright.config.ts` (whole file, 48 lines).
- `website/package.json` (devDependencies).

## Known facts

- Part 1 (2026-12-10, `1d1fefb`): `site.spec.ts` holds the WS-10.1 crawler and the WS-10.2 axe tests; CI green.
- Checked 2026-12-10: `lighthouse` 13.8.0 on npm, Apache-2.0, ESM (`exports` `./core/index.js`), `engines.node >= 22.19`; it brings `puppeteer-core`, `chrome-launcher` and `axe-core` among others. `scripts/ci/licenses.ts:10` allows Apache-2.0 and MPL-2.0.
- Playwright runs on Node from `.nvmrc` (`website.yml`, `actions/setup-node`), so the test imports `lighthouse` on Node.
- `website/playwright.config.ts` has one project, `chromium`, and `retries: 1` in CI.

## Code

- Files:
  - `website/package.json`: add `lighthouse` `13.8.0` to devDependencies, pinned exactly like the others: `cd website && bun add --dev --exact lighthouse@13.8.0` (updates the one `bun.lock`).
  - `website/playwright.config.ts`: export the site's origin next to `basePath`, `export const siteOrigin = siteUrl.origin;` with the comment `/** The site's origin: "http://127.0.0.1:4174" locally, the Pages host with SITE_URL. */`. Replace the `projects` line with two projects:

    ```ts
    projects: [
      {
        name: "chromium",
        use: { ...devices["Desktop Chrome"] },
        testIgnore: /lighthouse\.spec\.ts$/,
      },
      // WS-10.3 runs alone after every other test, so no other browser shares the CPU (D3).
      {
        name: "lighthouse",
        testMatch: /lighthouse\.spec\.ts$/,
        dependencies: ["chromium"],
      },
    ],
    ```

  - `website/tests/e2e/landing-page-lighthouse.spec.ts` (new). Top comment: `// WS-10.3: Lighthouse scores the landing page at least 90 in performance, accessibility, best practices and SEO, the median of three runs with Lighthouse's default (mobile) settings, against Playwright's Chromium over a remote debugging port (website-tests plan, D2 and D3).`
- Names in the spec: constants `minimumScore = 0.9`, `runCount = 3`, `lighthouseCategories = ["performance", "accessibility", "best-practices", "seo"] as const`; functions `findFreePort(): Promise<number>`, `runLighthouse(url: string, port: number)` (returns the run's result, the `lhr`), `medianScore(scores: number[]): number`, `costliestAudits(result, categoryId, count)` (the audit ids and titles that cost the most points); test title `WS-10.3 the landing page scores at least 90 in Lighthouse performance, accessibility, best practices and SEO`, inside `test.describe("Lighthouse budgets", ...)`.
- Logic:

  ```ts
  import { createServer } from "node:net";
  import { chromium, expect, test } from "@playwright/test";
  import lighthouse from "lighthouse";
  import { basePath, siteOrigin } from "../../playwright.config";

  findFreePort: createServer().listen(0, "127.0.0.1"), read address().port, close, resolve the port.

  test(title, async ({}, testInfo) => {
    test.setTimeout(300_000);
    const port = await findFreePort();
    // channel "chromium": full Chromium in new headless mode, which Lighthouse expects, not the headless shell.
    const browser = await chromium.launch({ channel: "chromium", args: [`--remote-debugging-port=${port}`] });
    try {
      const landingPageUrl = `${siteOrigin}${basePath}/`;
      const scoresByCategory = new Map(lighthouseCategories.map((categoryId) => [categoryId, [] as number[]]));
      let lastResult;
      for (let runNumber = 1; runNumber <= runCount; runNumber += 1) {
        // runLighthouse: lighthouse(url, { port, output: "json", logLevel: "error", onlyCategories: [...lighthouseCategories] }),
        // fails the test with "Lighthouse returned no result" when it returns undefined, returns runnerResult.lhr.
        lastResult = await runLighthouse(landingPageUrl, port);
        for each categoryId: push (lastResult.categories[categoryId]?.score ?? 0).
      }
      const summary = lighthouseCategories.map((categoryId) => ({ categoryId, median: medianScore(scores), runs: scores, costliestAudits: costliestAudits(lastResult, categoryId, 5) }));
      // Printed so CI's log shows the scores (part 3 reads them), and attached to the report.
      console.log(`Lighthouse ${landingPageUrl}: ${summary.map(s => `${s.categoryId} ${Math.round(s.median * 100)} (runs ${s.runs.map(r => Math.round(r * 100)).join(", ")})`).join("; ")}`);
      for each summary entry below minimumScore: console.log(`  ${categoryId} costliest: ${audits as "id (title)" joined ", "}`).
      await testInfo.attach("lighthouse-scores.json", { body: JSON.stringify(summary, null, 2), contentType: "application/json" });
      for (const entry of summary) {
        expect(entry.median, `${entry.categoryId} median ${Math.round(entry.median * 100)}`).toBeGreaterThanOrEqual(minimumScore);
      }
    } finally {
      await browser.close();
    }
  });

  medianScore: sort a copy ascending, return the middle value (runCount is odd).
  costliestAudits(result, categoryId, count): from result.categories[categoryId].auditRefs, keep refs with weight > 0
    whose audit score is a number below 1, sort by weight * (1 - score) descending, take count, map to `${id} (${title})`.
  ```

  Use the types `lighthouse` ships (for example `Result` / `RunnerResult` from `lighthouse`) instead of `any`; if a type name differs, use what its `types/` folder exports and say so in Handoff.
- Pattern to copy: `website/tests/e2e/pages-app-deploy.spec.ts:1` to `:7` (top comment, imports, `test.describe`); `website/playwright.config.ts:15` (`basePath` export).
- The `website live` job runs the same project against the deployed site after the merge; nothing changes in `website.yml`.
- Local checks: `bun scripts/ci/licenses.ts`, `bun run check`. Never run Playwright or Lighthouse locally.

## Steps

1. `git pull` on `feat/website-tests`; `bun install`.
2. Follow the Code section; `bun scripts/ci/licenses.ts` and `bun run check` pass.
3. Commit (`test:[#288] check the landing page against Lighthouse budgets, WS-10.3`) with Status and Handoff, push, wait for CI.
4. Read the four median scores from the `website build` log (the test prints them) and write them in Handoff. A budget miss is not this part's failure: record it for part 3 and say which audits cost the most points. A test that cannot run (Lighthouse cannot reach Chromium, an import error) is this part's to fix.

## Done when

- The WS-10.3 test runs in `website build` and prints the four median scores; Handoff lists them and, for any below 90, the audits that cost the most.
- `bun scripts/ci/licenses.ts` and `bun run check` pass; every other check passes or Handoff names a failure this part did not cause.

## Review before ending

- The `chromium` project does not pick up the Lighthouse spec, and the `lighthouse` project runs only after it.
- Tick this part in README Status and rewrite README Handoff.
