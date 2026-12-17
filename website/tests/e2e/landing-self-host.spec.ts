// The landing page's self-hosting (WS-07.9) on D2's fixture builds: `with-release` shows the beta
// of scripts/fixtures/releases/beta-with-manifest.json, which has a Docker image, and
// `without-release` has no release, so its landing page is the first beta's (WS-02.1).
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { docsPageOrder } from "../../lib/docs/docs-page-order";
import { basePath } from "../../playwright.config";

const wikiFolder = join(import.meta.dirname, "..", "..", "..", "docs", "wiki");
const downloadPath = `${basePath}/download/`;

test.describe("Landing page self-hosting", () => {
  test(
    "WS-07.9 with a release the hero has Self-host and the quick start has Docker and Binaries tabs",
    { tag: "@with-release" },
    async ({ page }) => {
      await page.goto(`${basePath}/`);
      const hero = page.locator("section#hero");
      await expect(hero.getByRole("link", { name: "Open the app" })).toBeVisible();
      const selfHost = hero.getByRole("link", { name: "Self-host" });
      await expect(selfHost).toHaveAttribute("href", downloadPath);

      const quickStart = page.locator("section#quick-start");
      const tabList = quickStart.getByRole("tablist");
      await expect(tabList).toBeVisible();
      const tabs = tabList.getByRole("tab");
      await expect(tabs).toHaveText(["browser", "docker", "binaries"]);
      const browserTab = tabList.getByRole("tab", { name: "browser" });
      const dockerTab = tabList.getByRole("tab", { name: "docker" });
      const binariesTab = tabList.getByRole("tab", { name: "binaries" });
      await expect(browserTab).toHaveAttribute("aria-selected", "true");
      await expect(browserTab).toHaveAttribute("aria-controls", "quick-start-panel-browser");
      await expect(quickStart.getByRole("tabpanel")).toHaveCount(1);
      await expect(quickStart.getByRole("tabpanel")).toHaveAttribute(
        "data-quick-start-panel",
        "browser",
      );
      await expect(
        quickStart.getByRole("tabpanel").getByRole("link", { name: "Open the app" }),
      ).toBeVisible();

      // Arrow keys move between the tabs and show each one's panel.
      await browserTab.focus();
      await page.keyboard.press("ArrowRight");
      await expect(dockerTab).toBeFocused();
      await expect(dockerTab).toHaveAttribute("aria-selected", "true");
      await expect(browserTab).toHaveAttribute("aria-selected", "false");
      const dockerPanel = quickStart.locator("#quick-start-panel-docker");
      await expect(dockerPanel).toBeVisible();
      await expect(quickStart.locator("#quick-start-panel-browser")).toBeHidden();
      const quickStartDockerCommand = (
        await dockerPanel.locator("[data-quick-start-command]").first().innerText()
      )
        .replace(/^\$\s*/, "")
        .trim();
      await expect(dockerPanel).toContainText("Open http://localhost:8080, where setup starts.");

      await page.keyboard.press("ArrowRight");
      await expect(binariesTab).toBeFocused();
      await expect(binariesTab).toHaveAttribute("aria-selected", "true");
      const binariesPanel = quickStart.locator("#quick-start-panel-binaries");
      await expect(binariesPanel).toBeVisible();
      await expect(binariesPanel.getByRole("link", { name: "Download page" })).toHaveAttribute(
        "href",
        downloadPath,
      );

      await page.keyboard.press("ArrowRight");
      await expect(browserTab).toBeFocused();
      await page.keyboard.press("ArrowLeft");
      await expect(binariesTab).toBeFocused();
      await page.keyboard.press("Home");
      await expect(browserTab).toBeFocused();
      await page.keyboard.press("End");
      await expect(binariesTab).toBeFocused();

      // Clicking a tab selects it too.
      await dockerTab.click();
      await expect(dockerPanel).toBeVisible();

      // The Docker tab's command is the one the Download page shows, from the same source.
      await selfHost.click();
      await expect(page).toHaveURL(new RegExp(`${downloadPath}$`));
      await expect(page.getByTestId("docker-command-text")).toHaveText(quickStartDockerCommand);
    },
  );

  test(
    "WS-07.9 with a release every quick start panel shows without JavaScript",
    { tag: "@with-release" },
    async ({ browser }) => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto(`${basePath}/`);
      const quickStart = page.locator("section#quick-start");
      for (const panelId of ["browser", "docker", "binaries"]) {
        await expect(quickStart.locator(`#quick-start-panel-${panelId}`)).toBeVisible();
      }
      await expect(quickStart.locator("#quick-start-panel-docker")).toContainText("docker run");
      await context.close();
    },
  );

  test(
    "WS-07.9 without a release there is no Self-host, one Browser panel and no link to /download/ anywhere",
    { tag: "@without-release" },
    async ({ page }) => {
      await page.goto(`${basePath}/`);
      const hero = page.locator("section#hero");
      await expect(hero.getByRole("link", { name: "Open the app" })).toBeVisible();
      await expect(hero.getByRole("link", { name: "Self-host" })).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText("Self-host");

      const quickStart = page.locator("section#quick-start");
      await expect(quickStart.getByRole("tablist")).toHaveCount(0);
      const tabs = quickStart.locator("[data-quick-start-tab]");
      await expect(tabs).toHaveCount(1);
      await expect(tabs).toHaveText("browser");
      expect(await quickStart.innerText()).not.toContain("Docker");
      await expect(quickStart.locator('[data-quick-start-steps="browser"] > li')).toHaveCount(3);

      const pagePaths = [
        `${basePath}/`,
        `${basePath}/changelog/`,
        ...docsPageOrder(wikiFolder).map((docsPath) => `${basePath}${docsPath}`),
      ];
      for (const pagePath of pagePaths) {
        const response = await page.goto(pagePath);
        expect(response?.status(), pagePath).toBe(200);
        await expect(page.locator('a[href*="/download"]'), pagePath).toHaveCount(0);
      }
    },
  );
});
