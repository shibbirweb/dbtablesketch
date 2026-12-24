import { readFileSync } from "node:fs";

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";

/** The version every release writes into the app's package.json. */
const { version: appVersion } = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
) as { version: string };

test.describe("app shell", () => {
  test("loads under the GitHub Pages base path with its name and version", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await expect(page).toHaveTitle(/DBTableSketch/);
    await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
    await expect(page.getByTestId("app-version")).toContainText(`Version ${appVersion}`);
    await expect(page.getByTestId("editor-coming-soon")).toBeVisible();
  });

  test("the theme toggle switches between light and dark", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(`${basePath}/`);
    const html = page.locator("html");
    await expect(html).not.toHaveClass(/dark/);
    const toggle = page.getByRole("button", { name: "Toggle light and dark theme" });
    await toggle.click();
    await expect(html).toHaveClass(/dark/);
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await toggle.click();
    await expect(html).not.toHaveClass(/dark/);
  });

  test("TH-04.4 axe finds no accessibility violations on the diagram list and the editor in light and dark", async ({
    page,
  }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const [path, heading] of [
        ["/", "Your diagrams"],
        ["/d/online-shop", "Online shop"],
      ] as const) {
        await page.goto(`${basePath}${path}`);
        await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
        const results = await new AxeBuilder({ page }).analyze();
        expect(
          results.violations,
          `${colorScheme} ${path}: ${JSON.stringify(results.violations, null, 2)}`,
        ).toEqual([]);
      }
    }
  });

  test("a ?route= deep link is restored before the router starts, keeping query and hash", async ({
    page,
  }) => {
    await page.goto(`${basePath}/?route=d/demo-diagram&view=code#table-users`);
    // demo-diagram is not saved in this browser, so the editor route says so.
    await expect(page.getByTestId("editor-problem")).toHaveText(
      "This diagram is not in this browser",
    );
    const url = new URL(page.url());
    expect(url.pathname).toBe(`${basePath}/d/demo-diagram`);
    expect(url.search).toBe("?view=code");
    expect(url.hash).toBe("#table-users");
  });
});
