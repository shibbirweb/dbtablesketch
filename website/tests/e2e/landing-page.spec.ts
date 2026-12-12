// The landing page for the first beta (WS-02, docs/plans/07-site.md): every section says only
// what the static mode editor does today. Each test opens its own page.
import { expect, test } from "@playwright/test";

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
});
