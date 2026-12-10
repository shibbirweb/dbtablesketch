// WS-10.3: Lighthouse scores the landing page at least 90 in performance, accessibility, best practices and SEO, the median of three runs with Lighthouse's default (mobile) settings, against Playwright's Chromium over a remote debugging port (website-tests plan, D2 and D3).
import { createServer } from "node:net";

import { chromium, expect, test } from "@playwright/test";
import lighthouse, { type Result } from "lighthouse";

import { basePath, siteOrigin } from "../../playwright.config";

const minimumScore = 0.9;
const runCount = 3;
const lighthouseCategories = ["performance", "accessibility", "best-practices", "seo"] as const;

type LighthouseCategoryId = (typeof lighthouseCategories)[number];

/** A free local port for Chromium's remote debugging, which Lighthouse connects to. */
function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      server.close(() => {
        resolve(port);
      });
    });
  });
}

/** One Lighthouse run on the page, returning its result (the lhr). */
async function runLighthouse(url: string, port: number): Promise<Result> {
  const runnerResult = await lighthouse(url, {
    port,
    output: "json",
    logLevel: "error",
    onlyCategories: [...lighthouseCategories],
  });
  if (runnerResult === undefined) {
    throw new Error("Lighthouse returned no result");
  }
  return runnerResult.lhr;
}

/** The middle score of the runs (runCount is odd). */
function medianScore(scores: number[]): number {
  const sortedScores = [...scores].sort((first, second) => first - second);
  return sortedScores[Math.floor(sortedScores.length / 2)] ?? 0;
}

/** The audits that cost the category the most points, as "id (title)". */
function costliestAudits(
  result: Result,
  categoryId: LighthouseCategoryId,
  count: number,
): string[] {
  const auditRefs = result.categories[categoryId]?.auditRefs ?? [];
  return auditRefs
    .map((auditRef) => ({ auditRef, audit: result.audits[auditRef.id] }))
    .filter(
      ({ auditRef, audit }) =>
        auditRef.weight > 0 && typeof audit?.score === "number" && audit.score < 1,
    )
    .map(({ auditRef, audit }) => ({
      id: auditRef.id,
      title: audit?.title ?? auditRef.id,
      lostPoints: auditRef.weight * (1 - (audit?.score ?? 0)),
    }))
    .sort((first, second) => second.lostPoints - first.lostPoints)
    .slice(0, count)
    .map((audit) => `${audit.id} (${audit.title})`);
}

test.describe("Lighthouse budgets", () => {
  // eslint-disable-next-line no-empty-pattern -- Playwright needs the fixture object pattern to pass testInfo.
  test("WS-10.3 the landing page scores at least 90 in Lighthouse performance, accessibility, best practices and SEO", async ({}, testInfo) => {
    test.setTimeout(300_000);
    const port = await findFreePort();
    // channel "chromium": full Chromium in new headless mode, which Lighthouse expects, not the headless shell.
    const browser = await chromium.launch({
      channel: "chromium",
      args: [`--remote-debugging-port=${port}`],
    });
    try {
      const landingPageUrl = `${siteOrigin}${basePath}/`;
      const scoresByCategory = new Map<LighthouseCategoryId, number[]>(
        lighthouseCategories.map((categoryId) => [categoryId, []]),
      );
      let lastResult: Result | undefined;
      for (let runNumber = 1; runNumber <= runCount; runNumber += 1) {
        lastResult = await runLighthouse(landingPageUrl, port);
        for (const categoryId of lighthouseCategories) {
          scoresByCategory.get(categoryId)?.push(lastResult.categories[categoryId]?.score ?? 0);
        }
      }
      const finalResult = lastResult;
      if (finalResult === undefined) {
        throw new Error("Lighthouse returned no result");
      }
      const summary = lighthouseCategories.map((categoryId) => {
        const runs = scoresByCategory.get(categoryId) ?? [];
        return {
          categoryId,
          median: medianScore(runs),
          runs,
          costliestAudits: costliestAudits(finalResult, categoryId, 5),
        };
      });
      // Printed so CI's log shows the scores (part 3 reads them), and attached to the report.
      const scoreLine = summary
        .map(
          (entry) =>
            `${entry.categoryId} ${Math.round(entry.median * 100)} (runs ${entry.runs
              .map((score) => Math.round(score * 100))
              .join(", ")})`,
        )
        .join("; ");
      console.log(`Lighthouse ${landingPageUrl}: ${scoreLine}`);
      for (const entry of summary) {
        if (entry.median < minimumScore) {
          console.log(`  ${entry.categoryId} costliest: ${entry.costliestAudits.join(", ")}`);
        }
      }
      await testInfo.attach("lighthouse-scores.json", {
        body: JSON.stringify(summary, null, 2),
        contentType: "application/json",
      });
      for (const entry of summary) {
        expect(
          entry.median,
          `${entry.categoryId} median ${Math.round(entry.median * 100)}`,
        ).toBeGreaterThanOrEqual(minimumScore);
      }
    } finally {
      await browser.close();
    }
  });
});
