// The landing page for the first beta (WS-02, docs/plans/07-site.md): every section says only
// what the static mode editor does today. Each test opens its own page.
import { expect, test } from "@playwright/test";

import {
  exportFormats,
  importFormats,
  sqlImportDatabases,
  supportedDatabases,
} from "../../lib/landing/product-facts";
import { basePath } from "../../playwright.config";
import { expectPathname } from "./app-deep-links";

test.describe("Landing page", () => {
  test("WS-02.1 the hero opens the app", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const hero = page.locator("section").first();
    await expect(hero.getByRole("heading", { level: 1 })).toBeVisible();

    const openTheApp = hero.getByRole("link", { name: "Open the app" });
    await expect(openTheApp).toHaveAttribute("href", /\/app\/$/);

    // Self-host is the Docker image (Phase 1b), and the page does not mention the GitHub Pages
    // copy (owner, 2026-12-12, D7).
    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toContain("Self-host");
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

    const sectionText = (await twoWays.innerText()).toLowerCase();
    expect(sectionText).not.toContain("code mode");
    expect(sectionText).not.toContain("dbml");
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

    const sectionText = await worksWith.innerText();
    expect(sectionText).not.toContain("SQL Server");
    expect(sectionText).not.toContain("SQLite");
  });

  test("WS-02.1 the quick start opens the app in the browser", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const quickStart = page.locator("section#quick-start");
    await expect(quickStart.getByRole("heading", { level: 2 })).toBeVisible();

    // One Browser panel: the Docker tab comes with the Docker image in Phase 1b (D7).
    const tabs = quickStart.locator("[data-quick-start-tab]");
    await expect(tabs).toHaveCount(1);
    await expect(tabs).toHaveText("browser");
    await expect(quickStart.getByRole("tablist")).toHaveCount(0);
    expect(await quickStart.innerText()).not.toContain("Docker");

    await expect(quickStart.locator("ol > li")).toHaveCount(3);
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

    // Only what the static mode editor does today (D5, D7): no later phase, no unreachable dialect.
    const sectionText = await features.innerText();
    const laterWords = [
      /self-host/i,
      /github pages/i,
      /sql server/i,
      /sqlite/i,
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
