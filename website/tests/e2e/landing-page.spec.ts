// The landing page for the first beta (WS-02, docs/plans/07-site.md): every section says only
// what the static mode editor does today. Each test opens its own page.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectPathname } from "./app-deep-links";

test.describe("Landing page", () => {
  test("WS-02.1 the hero opens the app and the GitHub Pages guide", async ({ page }) => {
    await page.goto(`${basePath}/`);
    const hero = page.locator("section").first();
    await expect(hero.getByRole("heading", { level: 1 })).toBeVisible();

    await expect(hero.getByRole("link", { name: "Open the app" })).toHaveAttribute(
      "href",
      /\/app\/$/,
    );

    const pageText = (await page.locator("body").innerText()).toLowerCase();
    expect(pageText).not.toContain("planned");
    expect(pageText).not.toContain("coming soon");

    await hero.getByRole("link", { name: "Self-host" }).click();
    await expectPathname(page, `${basePath}/docs/self-hosting/static-mode-on-github-pages/`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Your own copy on GitHub Pages" }),
    ).toBeVisible();
  });
});
