// The WS-10.1 link check, shared by the main build (site.spec.ts) and the `with-release` fixture
// build (download-page.spec.ts, WS-07.8): every page answers under the base path and every
// internal link resolves. Links to other origins (GitHub's release assets among them) are left out.
import { join } from "node:path";

import { type APIRequestContext, expect, type Page } from "@playwright/test";

import { docsPageOrder } from "../../lib/docs/docs-page-order";
import { basePath } from "../../playwright.config";

const wikiFolder = join(import.meta.dirname, "..", "..", "..", "docs", "wiki");

/** The pages every crawl starts from: the landing page, every docs page, the changelog, llms. */
export function siteStartPaths(): string[] {
  return [
    `${basePath}/`,
    ...docsPageOrder(wikiFolder).map((docsPath) => `${basePath}${docsPath}`),
    `${basePath}/changelog/`,
    `${basePath}/llms.txt`,
    `${basePath}/llms-full.txt`,
  ];
}

/**
 * Visits every page reachable from `startPaths` and checks each answers 200 and has an h1. The
 * app's pages are requested but not crawled; a build without the app (`hasApp: false`, the fixture
 * builds) skips them. Returns every path visited.
 */
export async function crawlSite(
  page: Page,
  request: APIRequestContext,
  { startPaths, hasApp }: { startPaths: string[]; hasApp: boolean },
): Promise<Set<string>> {
  const visited = new Set<string>();
  const queue = [...startPaths];
  while (queue.length > 0) {
    const path = queue.shift() ?? "";
    if (visited.has(path)) {
      continue;
    }
    const isAppPath = path.startsWith(`${basePath}/app/`);
    if (isAppPath && !hasApp) {
      continue;
    }
    visited.add(path);
    const response = await request.get(path);
    expect(response.status(), `${path} answered ${response.status()}`).toBe(200);
    if (isAppPath) {
      continue;
    }
    if (path.endsWith(".txt")) {
      const markdownLinks = [...(await response.text()).matchAll(/\]\((\/[^)\s]+)\)/g)];
      for (const markdownLink of markdownLinks) {
        // The targets are absolute paths; drop any # part.
        const linkedPath = (markdownLink[1] ?? "").split("#")[0] ?? "";
        if (linkedPath.startsWith(`${basePath}/`)) {
          queue.push(linkedPath);
        }
      }
      continue;
    }
    await page.goto(path);
    await expect(
      page.getByRole("heading", { level: 1 }).first(),
      `${path} has no h1`,
    ).toBeVisible();
    const hrefs = await page
      .locator("a[href]")
      .evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href));
    for (const href of hrefs) {
      const url = new URL(href);
      if (url.origin === new URL(page.url()).origin && url.pathname.startsWith(`${basePath}/`)) {
        queue.push(url.pathname);
      }
    }
  }
  return visited;
}

/** Fails unless every docs page was visited. */
export function expectEveryDocsPageVisited(visited: Set<string>): void {
  for (const docsPath of docsPageOrder(wikiFolder)) {
    expect(visited.has(`${basePath}${docsPath}`), `${docsPath} was not visited`).toBe(true);
  }
}
