import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { basePath } from "../../playwright.config";

// Paths, not whole URLs: the live site may answer on another scheme than the one Pages reports
// (http://shibbir.me redirects to https).
async function expectPathname(page: Page, pathname: string) {
  await expect(page).toHaveURL((url) => url.pathname === pathname);
}

async function expectAppAt(page: Page, diagramId: string) {
  await expect(page.getByTestId("editor-title")).toHaveText(`Diagram ${diagramId}`);
}

test.describe("Pages site", () => {
  test("WS-01.1 the landing page, the docs and the app load under the base path", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    await expect(
      page.getByRole("heading", { level: 1, name: "Design your database visually or in code." }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Read the docs" }).click();
    await expectPathname(page, `${basePath}/docs/`);
    await expect(page.getByRole("heading", { level: 1, name: "DBTableSketch" })).toBeVisible();

    await page.goto(`${basePath}/docs/getting-started/`);
    await expect(page.getByRole("heading", { level: 1, name: "Getting started" })).toBeVisible();

    await page.goto(`${basePath}/`);
    await page.getByRole("link", { name: "Open the app" }).first().click();
    await expectPathname(page, `${basePath}/app/`);
    await expect(page.getByTestId("editor-coming-soon")).toBeVisible();
  });

  test("WS-01.3 reloading a deep app link opens the app at that route", async ({ page }) => {
    const response = await page.goto(`${basePath}/app/d/demo-diagram`);
    // GitHub Pages answers with the website's 404.html, which sends the path to the app.
    expect(response?.status()).toBe(404);
    await expectAppAt(page, "demo-diagram");
    expect(new URL(page.url()).pathname).toBe(`${basePath}/app/d/demo-diagram`);

    await page.reload();
    await expectAppAt(page, "demo-diagram");
    expect(new URL(page.url()).pathname).toBe(`${basePath}/app/d/demo-diagram`);
  });

  test("WS-01.3 a deep app link keeps its query and its # part", async ({ page }) => {
    await page.goto(`${basePath}/app/d/demo-diagram?view=code#table-users`);
    await expectAppAt(page, "demo-diagram");
    const url = new URL(page.url());
    expect(url.pathname).toBe(`${basePath}/app/d/demo-diagram`);
    expect(url.search).toBe("?view=code");
    expect(url.hash).toBe("#table-users");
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

  test("axe finds no accessibility violations on the website in light and dark", async ({
    page,
  }) => {
    for (const path of [`${basePath}/`, `${basePath}/docs/`, `${basePath}/changelog/`]) {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        const results = await new AxeBuilder({ page }).analyze();
        expect(
          results.violations,
          `${path} ${colorScheme}: ${JSON.stringify(results.violations, null, 2)}`,
        ).toEqual([]);
      }
    }
  });
});
