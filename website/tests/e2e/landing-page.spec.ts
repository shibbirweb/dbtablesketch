// The landing page for the first beta (WS-02, docs/plans/07-site.md): every section says only
// what the static mode editor does today. Each test opens its own page.
import { expect, type Locator, type Page, test } from "@playwright/test";

import {
  exportFormats,
  importFormats,
  productCounts,
  sqlImportDatabases,
  supportedDatabases,
} from "../../lib/landing/product-facts";
import { basePath, siteOrigin } from "../../playwright.config";
import { expectPathname } from "./app-deep-links";

/** What each number on the page counts: its figure and the items of the list it links to. */
const numberedLists = [
  { numberId: "databases", count: productCounts.databases, itemSelector: "[data-database]" },
  {
    numberId: "import-formats",
    count: productCounts.importFormats,
    itemSelector: "[data-import-format]",
  },
  {
    numberId: "export-formats",
    count: productCounts.exportFormats,
    itemSelector: "[data-export-format]",
  },
];

/** True when a URL the page loads or points a resource at belongs to this site. */
function isSiteUrl(resourceUrl: string): boolean {
  return resourceUrl.startsWith("data:") || new URL(resourceUrl).origin === siteOrigin;
}

/**
 * The host's analytics on the live site (WS-02.2, owner 2026-12-16): Cloudflare injects its Web
 * Analytics beacon, which reports without cookies. Only its script and report addresses pass.
 */
function isHostAnalyticsUrl(resourceUrl: string): boolean {
  const url = new URL(resourceUrl);
  return (
    (url.origin === "https://static.cloudflareinsights.com" &&
      url.pathname.startsWith("/beacon.min.js")) ||
    (url.origin === "https://cloudflareinsights.com" && url.pathname.startsWith("/cdn-cgi/rum"))
  );
}

/**
 * Watches for the end of a scroll that leaves the section's top in the viewport. The page scrolls
 * smoothly, so a heading is in view well before the scroll ends; a scroll that ends elsewhere (the
 * jump back to a link before it is clicked) does not count.
 */
async function watchScrollTo(section: Locator) {
  const scrollWatch = await section.evaluateHandle((sectionElement) => {
    const watch = { hasEnded: false };
    document.addEventListener("scrollend", () => {
      const sectionTop = sectionElement.getBoundingClientRect().top;
      if (sectionTop >= 0 && sectionTop < window.innerHeight) {
        watch.hasEnded = true;
      }
    });
    return watch;
  });
  return { hasEnded: () => scrollWatch.evaluate((watch) => watch.hasEnded) };
}

/**
 * Whether this build shows a release (WS-07.2): the main build reads the real releases, so it has
 * the hero's Self-host link once a release has a Docker image, and these tests hold either way.
 */
async function hasShownRelease(page: Page): Promise<boolean> {
  return (await page.locator("section#hero").getByRole("link", { name: "Self-host" }).count()) > 0;
}

test.describe("Landing page", () => {
  test("WS-02.1 the landing page shows its sections in the order of 07-site.md", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    const sectionIds = await page
      .locator("section[id]")
      .evaluateAll((sections) => sections.map((section) => section.id));
    expect(sectionIds).toEqual([
      "hero",
      "how-it-works",
      "two-ways",
      "quick-start",
      "works-with",
      "features",
      "numbers",
      "open-source",
    ]);

    // The footer comes after the last section. It sits inside the layout's main element, so it
    // is found as the footer element, not by the contentinfo landmark.
    await expect(page.locator("footer")).toHaveCount(1);
    const isFooterLast = await page.evaluate(() => {
      const openSource = document.querySelector("section#open-source");
      const siteFooter = document.querySelector("footer");
      if (!openSource || !siteFooter) {
        return false;
      }
      return Boolean(
        openSource.compareDocumentPosition(siteFooter) & Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });
    expect(isFooterLast).toBe(true);
  });

  test("WS-02.2 every animation stops under reduced motion", async ({ page }) => {
    const runningAnimationCount = () =>
      page.evaluate(
        () =>
          document.getAnimations().filter((animation) => animation.playState === "running").length,
      );

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${basePath}/`);
    await page.locator("footer").scrollIntoViewIfNeeded();
    await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);

    // Without the preference the page does move, so the check above means something.
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(`${basePath}/`);
    await expect.poll(runningAnimationCount).toBeGreaterThan(0);
  });

  test("WS-02.2 the landing page loads nothing from other sites but the host's analytics and sets no cookies", async ({
    page,
    context,
  }) => {
    const requestedUrls: string[] = [];
    page.on("request", (request) => {
      requestedUrls.push(request.url());
    });

    await page.goto(`${basePath}/`, { waitUntil: "networkidle" });
    await page.locator("footer").scrollIntoViewIfNeeded();
    await page.waitForLoadState("networkidle");

    expect(requestedUrls.length).toBeGreaterThan(0);
    expect(
      requestedUrls.filter(
        (requestedUrl) => !isSiteUrl(requestedUrl) && !isHostAnalyticsUrl(requestedUrl),
      ),
    ).toEqual([]);
    expect(await context.cookies()).toEqual([]);

    const resourceUrls = await page
      .locator("script[src], link[href], img[src]")
      .evaluateAll((elements) =>
        elements.map((element) =>
          element instanceof HTMLLinkElement
            ? element.href
            : (element as HTMLScriptElement | HTMLImageElement).src,
        ),
      );
    expect(resourceUrls.length).toBeGreaterThan(0);
    expect(
      resourceUrls.filter(
        (resourceUrl) => !isSiteUrl(resourceUrl) && !isHostAnalyticsUrl(resourceUrl),
      ),
    ).toEqual([]);
  });

  test("WS-02.3 each number matches the list it links to", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const numbers = page.locator("section#numbers");
    await expect(numbers.getByRole("heading", { level: 2 })).toBeVisible();
    await expect(numbers.locator("[data-number]")).toHaveCount(numberedLists.length);

    for (const numberedList of numberedLists) {
      const numberLink = numbers.locator(`a[data-number="${numberedList.numberId}"]`);
      await expect(numberLink.locator("[data-number-figure]")).toHaveText(
        String(numberedList.count),
      );

      const listHref = await numberLink.getAttribute("href");
      expect(listHref).toMatch(/^#[a-z-]+$/);
      const listedSection = page.locator(`section${listHref}`);
      await expect(listedSection.locator(numberedList.itemSelector)).toHaveCount(
        numberedList.count,
      );

      const scrollToList = await watchScrollTo(listedSection);
      await numberLink.click();
      await expect(page).toHaveURL(new RegExp(`${listHref}$`));
      await expect(listedSection.getByRole("heading", { level: 2 })).toBeInViewport();
      // Two numbers link to the same list: a click on the second while the page still scrolls
      // there for the first leaves the page where the click was.
      await expect.poll(() => scrollToList.hasEnded()).toBe(true);
    }
  });

  test("WS-02.1 the hero opens the app", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const hero = page.locator("section").first();
    await expect(hero.getByRole("heading", { level: 1 })).toBeVisible();

    const openTheApp = hero.getByRole("link", { name: "Open the app" });
    await expect(openTheApp).toHaveAttribute("href", /\/app\/$/);

    // Self-host is the Docker image (owner, 2026-12-12, D7): this build reads the real releases, so
    // the hero has the button only once a release has one (WS-07.9, landing-self-host.spec.ts on
    // the fixture builds). The page never mentions the GitHub Pages copy.
    const bodyText = await page.locator("body").innerText();
    if (await hasShownRelease(page)) {
      await expect(hero.getByRole("link", { name: "Self-host" })).toHaveAttribute(
        "href",
        `${basePath}/download/`,
      );
    } else {
      expect(bodyText).not.toContain("Self-host");
    }
    expect(bodyText).not.toContain("GitHub Pages");
    const pageText = bodyText.toLowerCase();
    expect(pageText).not.toContain("planned");
    expect(pageText).not.toContain("coming soon");

    await openTheApp.click();
    await expectPathname(page, `${basePath}/app/`);
    await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
  });

  test("WS-02.1 how it works lists every import and export format", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const howItWorks = page.locator("section#how-it-works");
    await expect(howItWorks.getByRole("heading", { level: 2 })).toBeVisible();

    const importItems = howItWorks.locator('[data-format-list="import"] > li');
    await expect(importItems).toHaveCount(importFormats.length);
    for (const [index, format] of importFormats.entries()) {
      await expect(importItems.nth(index)).toHaveAttribute("data-import-format", format.id);
      await expect(importItems.nth(index)).toContainText(format.name);
    }

    const exportItems = howItWorks.locator('[data-format-list="export"] > li');
    await expect(exportItems).toHaveCount(exportFormats.length);
    for (const [index, format] of exportFormats.entries()) {
      await expect(exportItems.nth(index)).toHaveAttribute("data-export-format", format.id);
      await expect(exportItems.nth(index)).toContainText(format.name);
    }
  });

  test("WS-02.1 two ways to design shows the canvas and a SQL dump", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const twoWays = page.locator("section#two-ways");
    await expect(twoWays.getByRole("heading", { level: 2 })).toBeVisible();
    await expect(twoWays.locator("figure")).toHaveCount(2);

    const canvas = twoWays.locator('figure[data-two-ways="canvas"]');
    await expect(canvas.getByText("users", { exact: true })).toBeVisible();
    await expect(canvas.getByText("orders", { exact: true })).toBeVisible();

    const sqlDump = twoWays.locator('figure[data-two-ways="sql-dump"]');
    await expect(sqlDump.locator("pre")).toContainText("CREATE TABLE");
    await expect(sqlDump.locator("pre")).toContainText("REFERENCES users (id)");
    for (const database of sqlImportDatabases) {
      await expect(sqlDump).toContainText(database.name);
    }
    await expect(sqlDump).toContainText("public GitHub repository");

    // DBML is imported (IM-09); writing it next to the canvas, code mode, is not built yet.
    const sectionText = (await twoWays.innerText()).toLowerCase();
    expect(sectionText).toContain("drop a sql dump, dbml or a rails schema.rb");
    expect(sectionText).not.toContain("code mode");
  });

  test("WS-02.1 works with lists the databases as text badges", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const worksWith = page.locator("section#works-with");
    await expect(worksWith.getByRole("heading", { level: 2 })).toBeVisible();

    const databaseItems = worksWith.locator("[data-database-list] > li");
    await expect(databaseItems).toHaveCount(supportedDatabases.length);
    for (const [index, database] of supportedDatabases.entries()) {
      await expect(databaseItems.nth(index)).toHaveAttribute("data-database", database.id);
      await expect(databaseItems.nth(index)).toHaveText(database.name);
    }

    // Text badges only: no logos, and every icon is decorative.
    await expect(worksWith.locator("img")).toHaveCount(0);
    await expect(worksWith.locator('svg:not([aria-hidden="true"])')).toHaveCount(0);
  });

  test("WS-02.1 the quick start opens the app in the browser", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const quickStart = page.locator("section#quick-start");
    await expect(quickStart.getByRole("heading", { level: 2 })).toBeVisible();

    // One Browser panel until a release has a Docker image (D7); with one, a tab list whose first
    // tab is Browser (WS-07.9, landing-self-host.spec.ts on the fixture builds).
    const tabs = quickStart.locator("[data-quick-start-tab]");
    if (await hasShownRelease(page)) {
      await expect(tabs).toHaveText(["browser", "docker", "binaries"]);
      await expect(quickStart.getByRole("tab", { name: "browser" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
    } else {
      await expect(tabs).toHaveCount(1);
      await expect(tabs).toHaveText("browser");
      await expect(quickStart.getByRole("tablist")).toHaveCount(0);
      expect(await quickStart.innerText()).not.toContain("Docker");
    }

    await expect(quickStart.locator('[data-quick-start-steps="browser"] > li')).toHaveCount(3);
    const openTheApp = quickStart.getByRole("link", { name: "Open the app" });
    await expect(openTheApp).toHaveAttribute("href", /\/app\/$/);
  });

  test("WS-02.1 the features section shows six cards of working features", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const features = page.locator("section#features");
    await expect(features.getByRole("heading", { level: 2 })).toBeVisible();

    const featureCards = features.locator("[data-feature-list] > li");
    const featureIds = [
      "canvas-editor",
      "import-and-export",
      "saving",
      "schema-checks",
      "large-diagrams",
      "keyboard-and-themes",
    ];
    await expect(featureCards).toHaveCount(featureIds.length);
    for (const [index, featureId] of featureIds.entries()) {
      const featureCard = featureCards.nth(index);
      await expect(featureCard).toHaveAttribute("data-feature", featureId);
      await expect(featureCard.getByRole("heading", { level: 3 })).toBeVisible();
    }

    // Only what the static mode editor does today (D5, D7): no later phase.
    // Markdown for AI is a format that works today, so only its exact name may say AI.
    const markdownFormatName = exportFormats.find((format) => format.id === "markdownForAi")!.name;
    const sectionText = (await features.innerText()).replaceAll(markdownFormatName, "");
    const laterWords = [
      /self-host/i,
      /github pages/i,
      /code mode/i,
      /docker/i,
      /\bteams?\b/i,
      /real[ -]time/i,
      /\bAI\b/,
      /\bMCP\b/,
    ];
    for (const laterWord of laterWords) {
      expect(sectionText).not.toMatch(laterWord);
    }
  });
});
