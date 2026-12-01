import { readFileSync } from "node:fs";
import { join } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { parseChangelog } from "../../lib/changelog/parse-changelog";
import { docsPageOrder, sidebarLinkOrder } from "../../lib/docs/docs-page-order";
import { basePath } from "../../playwright.config";

const repositoryFolder = join(import.meta.dirname, "..", "..", "..");
const wikiFolder = join(repositoryFolder, "docs", "wiki");

/** The `## ` headings of a wiki page, outside code blocks: what its table of contents lists. */
function secondLevelHeadings(docsUrlPath: string): string[] {
  const slug = docsUrlPath.replace(/^\/docs\/?/, "").replace(/\/$/, "");
  const markdown = readFileSync(join(wikiFolder, `${slug === "" ? "index" : slug}.md`), "utf8");
  const withoutCode = markdown.replace(/```[\s\S]*?```/g, "");
  return [...withoutCode.matchAll(/^## (.+)$/gm)].map((match) => (match[1] ?? "").trim());
}

// Paths, not whole URLs: the live site may answer on another scheme than the one Pages reports
// (http://shibbir.me redirects to https).
async function expectPathname(page: Page, pathname: string) {
  await expect(page).toHaveURL((url) => url.pathname === pathname);
}

/** The deep link tests open a diagram the test first creates in the app, saved in this browser. */
const deepLinkDiagramName = "Deep link diagram";

/** Creates a diagram with New diagram and returns its id, the last part of its editor path. */
async function createDiagramInApp(page: Page): Promise<string> {
  await page.goto(`${basePath}/app/`);
  await page.getByRole("button", { name: "New diagram" }).click();
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  await dialog.getByRole("textbox", { name: "Name" }).fill(deepLinkDiagramName);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expectAppAtDeepLinkDiagram(page);
  const editorPathPrefix = `${basePath}/app/d/`;
  const pathname = new URL(page.url()).pathname;
  expect(pathname.startsWith(editorPathPrefix)).toBe(true);
  return pathname.slice(editorPathPrefix.length);
}

async function expectAppAtDeepLinkDiagram(page: Page) {
  await expect(page.getByTestId("editor-title")).toHaveText(deepLinkDiagramName);
}

test.describe("Pages site", () => {
  test("WS-01.1 the landing page, the docs and the app load under the base path", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Design your database visually or in code" }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Read the docs" }).click();
    await expectPathname(page, `${basePath}/docs/`);
    await expect(page.getByRole("heading", { level: 1, name: "Introduction" })).toBeVisible();

    await page.goto(`${basePath}/docs/getting-started/`);
    await expect(page.getByRole("heading", { level: 1, name: "Getting started" })).toBeVisible();

    await page.goto(`${basePath}/`);
    // The hero's button opens the app in the same tab; the header's link opens a new one.
    await page.locator("section").first().getByRole("link", { name: "Open the app" }).click();
    await expectPathname(page, `${basePath}/app/`);
    await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
  });

  test("WS-01.3 reloading a deep app link opens the app at that route", async ({ page }) => {
    const diagramId = await createDiagramInApp(page);
    const response = await page.goto(`${basePath}/app/d/${diagramId}`);
    // GitHub Pages answers with the website's 404.html, which sends the path to the app.
    expect(response?.status()).toBe(404);
    await expectAppAtDeepLinkDiagram(page);
    expect(new URL(page.url()).pathname).toBe(`${basePath}/app/d/${diagramId}`);

    await page.reload();
    await expectAppAtDeepLinkDiagram(page);
    expect(new URL(page.url()).pathname).toBe(`${basePath}/app/d/${diagramId}`);
  });

  test("WS-01.3 a deep app link keeps its query and its # part", async ({ page }) => {
    const diagramId = await createDiagramInApp(page);
    await page.goto(`${basePath}/app/d/${diagramId}?view=code#table-users`);
    await expectAppAtDeepLinkDiagram(page);
    const url = new URL(page.url());
    expect(url.pathname).toBe(`${basePath}/app/d/${diagramId}`);
    expect(url.search).toBe("?view=code");
    expect(url.hash).toBe("#table-users");
  });

  test("WS-03.3 the docs search finds a docs page by its text", async ({ page }) => {
    await page.goto(`${basePath}/docs/`);
    await page
      .getByRole("button", { name: /search/i })
      .first()
      .click();
    const searchBox = page
      .getByRole("dialog")
      .getByRole("textbox")
      .or(page.getByPlaceholder(/search/i).last());
    await searchBox.fill("sun and moon");
    await page.getByRole("dialog").getByText("Getting started").first().click();
    await expectPathname(page, `${basePath}/docs/getting-started/`);
  });

  test("WS-03.2 the sidebar, table of contents and previous / next links follow meta.json", async ({
    page,
  }) => {
    const pageOrder = docsPageOrder(wikiFolder);
    const sidebarOrder = sidebarLinkOrder(wikiFolder).map((path) => `${basePath}${path}`);
    expect(pageOrder.length).toBeGreaterThan(1);

    for (const docsPath of pageOrder) {
      await page.goto(`${basePath}${docsPath}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

      // The sidebar lists the meta.json entries in order, after the app link from the header.
      const sidebarLinks = await page
        .locator(`#nd-sidebar a[data-active][href^="${basePath}/"]`)
        .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
      expect(sidebarLinks.filter((href) => href !== `${basePath}/app/`)).toEqual(sidebarOrder);

      // The table of contents lists the page's second-level headings.
      const tableOfContents = page.locator("#nd-toc");
      for (const heading of secondLevelHeadings(docsPath)) {
        await expect(
          tableOfContents.getByRole("link", { name: heading, exact: true }),
        ).toBeVisible();
      }

      // The previous / next links at the end of the page are its neighbours in the sidebar.
      const position = sidebarOrder.indexOf(`${basePath}${docsPath}`);
      const neighbours = [sidebarOrder[position - 1], sidebarOrder[position + 1]].filter(
        (path) => path !== undefined,
      );
      const pagerLinks = await page
        .locator("article#nd-page > div:last-child > a")
        .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
      expect(pagerLinks, `previous / next on ${docsPath}`).toEqual(neighbours);
    }
  });

  test("WS-06.1 /changelog/ renders CHANGELOG.md, [Unreleased] first, then each release with its date", async ({
    page,
  }) => {
    const releases = parseChangelog(readFileSync(join(repositoryFolder, "CHANGELOG.md"), "utf8"));
    expect(releases[0]?.version).toBe("Unreleased");

    await page.goto(`${basePath}/changelog/`);
    const releaseSections = page.getByTestId("changelog-release");
    await expect(releaseSections).toHaveCount(releases.length);
    for (const [index, release] of releases.entries()) {
      const releaseSection = releaseSections.nth(index);
      const releaseHeading = releaseSection.getByRole("heading", { level: 2 });
      await expect(releaseHeading).toContainText(release.version);
      if (release.releaseDate !== "") {
        await expect(releaseHeading).toContainText(release.releaseDate);
      }
      await expect(releaseSection.getByRole("listitem")).toHaveCount(
        release.groups.reduce((count, group) => count + group.entries.length, 0),
      );
    }
  });

  test("WS-05.1 llms.txt links every docs page with its description, llms-full.txt holds their text", async ({
    request,
  }) => {
    const llmsResponse = await request.get(`${basePath}/llms.txt`);
    expect(llmsResponse.status()).toBe(200);
    const llmsText = await llmsResponse.text();
    expect(llmsText).toMatch(/^# DBTableSketch\n\n> /);

    const fullResponse = await request.get(`${basePath}/llms-full.txt`);
    expect(fullResponse.status()).toBe(200);
    const fullText = await fullResponse.text();

    const linkedUrls = [...llmsText.matchAll(/\]\((\/[^)]+)\)/g)].map((match) => match[1] ?? "");
    for (const docsPath of docsPageOrder(wikiFolder)) {
      const docsUrl = `${basePath}${docsPath}`;
      // Listed as "- [Title](url): description", with a description.
      expect(llmsText).toMatch(new RegExp(`- \\[[^\\]]+\\]\\(${docsUrl}\\): \\S`));
      expect(fullText).toContain(`Source: ${docsUrl}\n`);
    }
    // Every address it gives answers.
    for (const linkedUrl of linkedUrls) {
      expect((await request.get(linkedUrl)).status(), linkedUrl).toBe(200);
    }
  });

  test("WS-05.2 the getting started page shows the Install with AI prompt and links its guide", async ({
    page,
  }) => {
    await page.goto(`${basePath}/docs/getting-started/`);
    await expect(page.getByRole("heading", { level: 2, name: "Install with AI" })).toBeVisible();
    await expect(
      page.locator("pre").filter({ hasText: "Help me publish my own copy" }),
    ).toContainText("$ gh repo fork shibbirweb/dbtablesketch --clone=false --default-branch-only");
    await page.getByRole("link", { name: "Your own copy on GitHub Pages" }).first().click();
    await expectPathname(page, `${basePath}/docs/self-hosting/static-mode-on-github-pages/`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Your own copy on GitHub Pages" }),
    ).toBeVisible();
  });

  test("the theme switch sets the theme it shows and keeps it after a reload", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(`${basePath}/`);
    const html = page.locator("html");
    const themeSwitch = () =>
      page.getByRole("group", { name: "Theme" }).filter({ visible: true }).first();
    await expect(html).not.toHaveClass(/dark/);
    await expect(themeSwitch().getByRole("button")).toHaveCount(2);
    await expect(themeSwitch().getByRole("button", { name: "Light" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await themeSwitch().getByRole("button", { name: "Dark" }).click();
    await expect(html).toHaveClass(/dark/);
    await expect(themeSwitch().getByRole("button", { name: "Dark" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // Clicking the current choice again keeps it.
    await themeSwitch().getByRole("button", { name: "Dark" }).click();
    await expect(html).toHaveClass(/dark/);

    await page.reload();
    await expect(html).toHaveClass(/dark/);

    await themeSwitch().getByRole("button", { name: "Light" }).click();
    await expect(html).not.toHaveClass(/dark/);

    // The docs pages use the same switch.
    await page.goto(`${basePath}/docs/`);
    await themeSwitch().getByRole("button", { name: "Dark" }).click();
    await expect(html).toHaveClass(/dark/);
  });

  test("other missing paths show the website's not found page", async ({ page }) => {
    const response = await page.goto(`${basePath}/no-such-page/`);
    expect(response?.status()).toBe(404);
    await expect(page.getByTestId("not-found-title")).toHaveText("Page not found");
    expect(new URL(page.url()).pathname).toBe(`${basePath}/no-such-page/`);
  });

  test("every internal link resolves", async ({ page, request }) => {
    const visited = new Set<string>();
    const queue = [`${basePath}/`];
    while (queue.length > 0) {
      const path = queue.shift() ?? "";
      if (visited.has(path)) {
        continue;
      }
      visited.add(path);
      const response = await request.get(path);
      expect(response.status(), `${path} answered ${response.status()}`).toBe(200);
      if (path.startsWith(`${basePath}/app/`)) {
        continue;
      }
      await page.goto(path);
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
    expect([...visited]).toEqual(
      expect.arrayContaining([
        `${basePath}/`,
        `${basePath}/docs/`,
        `${basePath}/docs/getting-started/`,
        `${basePath}/changelog/`,
        `${basePath}/app/`,
      ]),
    );
  });

  for (const pagePath of ["/", "/docs/", "/changelog/"]) {
    test(`axe finds no accessibility violations on ${pagePath} in light and dark`, async ({
      page,
    }) => {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await page.goto(`${basePath}${pagePath}`);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        // WCAG 2.1 A and AA rules, as in SendMock: Fumadocs' table of contents sits outside a
        // landmark, which only axe's best-practice "region" rule reports.
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        expect(
          results.violations,
          `${pagePath} ${colorScheme}: ${JSON.stringify(results.violations, null, 2)}`,
        ).toEqual([]);
      }
    });
  }
});
