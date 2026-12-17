// The Download page (WS-07) on D2's fixture builds: `with-release` shows the beta of
// scripts/fixtures/releases/beta-with-manifest.json, `without-release` has no release.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page, test } from "@playwright/test";

import type { ReleasesFixture } from "../../scripts/fetch-shown-release";
import { basePath } from "../../playwright.config";
import { crawlSite, expectEveryDocsPageVisited, siteStartPaths } from "./site-crawl";

const betaFixture = JSON.parse(
  readFileSync(
    join(
      import.meta.dirname,
      "..",
      "..",
      "scripts",
      "fixtures",
      "releases",
      "beta-with-manifest.json",
    ),
    "utf8",
  ),
) as ReleasesFixture;
const betaRelease = betaFixture.releases[0]!;
const archiveAssets = betaRelease.assets.filter((asset) => asset.name.startsWith("dbtablesketch-"));
const sha256SumsAsset = betaRelease.assets.find((asset) => asset.name === "SHA256SUMS")!;
const dockerCommand =
  "docker run -d -p 8080:8080 -v dbtablesketch-data:/data ghcr.io/shibbirweb/dbtablesketch:beta";

const userAgents = {
  macos:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  windows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  linux:
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  unknown: "UnknownBrowser/1.0",
};

/** The manifest's order (scripts/fixtures/releases/beta-with-manifest.json), which the build keeps. */
const manifestOrder = ["linux: x86_64 aarch64", "macos: x86_64 aarch64", "windows: x86_64"];

/**
 * The browser's `navigator.userAgentData`: none, as in Safari and Firefox (so the test runner's own
 * computer never shows through), or one that reports the given CPU architecture.
 */
function userAgentDataScript(architecture: "x86" | "arm" | null): string {
  const value =
    architecture === null
      ? "undefined"
      : `{ platform: "macOS", mobile: false, brands: [], getHighEntropyValues: async () => ({ architecture: "${architecture}" }) }`;
  return `Object.defineProperty(Navigator.prototype, "userAgentData", { configurable: true, get: () => (${value}) });`;
}

async function openDownloadPageAs(
  browser: Browser,
  {
    userAgent,
    architecture = null,
    isJavaScriptEnabled = true,
  }: { userAgent: string; architecture?: "x86" | "arm" | null; isJavaScriptEnabled?: boolean },
): Promise<Page> {
  const context = await browser.newContext({ userAgent, javaScriptEnabled: isJavaScriptEnabled });
  await context.addInitScript(userAgentDataScript(architecture));
  const page = await context.newPage();
  await page.goto(`${basePath}/download/`);
  return page;
}

/** The OS groups in page order, each with its archives' architectures. */
async function binariesOrder(page: Page): Promise<string[]> {
  return page.locator("[data-testid=binaries] section[data-os]").evaluateAll((groups) =>
    groups.map((group) => {
      const architectures = [...group.querySelectorAll("[data-architecture]")].map((archive) =>
        archive.getAttribute("data-architecture"),
      );
      return `${group.getAttribute("data-os")}: ${architectures.join(" ")}`;
    }),
  );
}

/** Whether the Docker block comes before the binaries in the page. */
async function isDockerAboveBinaries(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const docker = document.querySelector('[data-testid="docker-command"]');
    const binaries = document.querySelector('[data-testid="binaries"]');
    if (docker === null || binaries === null) {
      return false;
    }
    return Boolean(docker.compareDocumentPosition(binaries) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
}

test.describe("Download page", () => {
  test(
    "WS-07.2 the header shows the version, the Beta label, the release date and the notes link",
    { tag: "@with-release" },
    async ({ page }) => {
      await page.goto(`${basePath}/download/`);
      await expect(page).toHaveTitle(/^Download/);
      const header = page.getByTestId("download-header");
      await expect(
        header.getByRole("heading", { level: 1, name: /Download DBTableSketch 0\.1\.0-beta\.1/ }),
      ).toBeVisible();
      await expect(header.getByTestId("beta-label")).toHaveText("Beta");
      await expect(header.locator("time")).toHaveText("2026-12-20");
      await expect(header.getByRole("link", { name: "Release notes" })).toHaveAttribute(
        "href",
        betaRelease.html_url,
      );
    },
  );

  test(
    "WS-07.3 the Docker command comes first with its tag, and Copy puts exactly it on the clipboard",
    { tag: "@with-release" },
    async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await page.goto(`${basePath}/download/`);

      const dockerBlock = page.getByTestId("docker-command");
      await expect(dockerBlock.getByTestId("docker-command-text")).toHaveText(dockerCommand);
      await expect(dockerBlock).toContainText(
        "Then open http://localhost:8080, where setup starts.",
      );

      // The Docker block comes before the binaries in the page's order.
      expect(await isDockerAboveBinaries(page)).toBe(true);

      await dockerBlock.getByRole("button", { name: "Copy the Docker command" }).click();
      await expect(dockerBlock.getByRole("button", { name: "Copy the Docker command" })).toHaveText(
        "Copied",
      );
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(dockerCommand);
    },
  );

  test(
    "WS-07.4 one entry per archive grouped by OS with size, link and SHA-256, then SHA256SUMS with each OS's check command",
    { tag: "@with-release" },
    async ({ page }) => {
      await page.goto(`${basePath}/download/`);
      const binaries = page.getByTestId("binaries");

      await expect(binaries.getByTestId("binary-archive")).toHaveCount(archiveAssets.length);
      for (const asset of archiveAssets) {
        const entry = binaries.getByTestId("binary-archive").filter({ hasText: asset.name });
        await expect(entry.getByRole("link", { name: asset.name })).toHaveAttribute(
          "href",
          asset.browser_download_url,
        );
        await expect(entry).toContainText(/\d+\.\d MB/);
        await expect(entry).toContainText(asset.digest!.replace("sha256:", ""));
      }

      // Every archive sits in its OS's group.
      for (const os of ["macos", "windows", "linux"]) {
        const group = binaries.locator(`[data-os="${os}"]`);
        await expect(group).toHaveCount(1);
        const groupArchives = archiveAssets.filter((asset) =>
          os === "macos"
            ? asset.name.includes("apple-darwin")
            : os === "windows"
              ? asset.name.endsWith(".zip")
              : asset.name.includes("linux"),
        );
        await expect(group.getByTestId("binary-archive")).toHaveCount(groupArchives.length);
      }
      await expect(binaries.locator('[data-os="macos"] h3')).toHaveText("macOS");
      await expect(binaries.locator('[data-os="windows"] h3')).toHaveText("Windows");
      await expect(binaries.locator('[data-os="linux"] h3')).toHaveText("Linux");

      await expect(binaries.getByRole("link", { name: "SHA256SUMS" })).toHaveAttribute(
        "href",
        sha256SumsAsset.browser_download_url,
      );
      await expect(binaries).toContainText("shasum -a 256 -c SHA256SUMS");
      await expect(binaries).toContainText("sha256sum -c SHA256SUMS");
      await expect(binaries).toContainText("Get-FileHash");
      await expect(binaries).toContainText("./dbtablesketch");
      await expect(binaries).toContainText(".\\dbtablesketch.exe");
    },
  );

  test(
    "WS-07.5 the visitor's OS group comes first: macOS with aarch64 first, Windows, Linux",
    { tag: "@with-release" },
    async ({ browser }) => {
      const expectedOrders = [
        {
          userAgent: userAgents.macos,
          os: "macos",
          order: ["macos: aarch64 x86_64", "linux: x86_64 aarch64", "windows: x86_64"],
        },
        {
          userAgent: userAgents.windows,
          os: "windows",
          order: ["windows: x86_64", "linux: x86_64 aarch64", "macos: x86_64 aarch64"],
        },
        { userAgent: userAgents.linux, os: "linux", order: manifestOrder },
      ];
      for (const expected of expectedOrders) {
        const page = await openDownloadPageAs(browser, { userAgent: expected.userAgent });
        await expect(page.getByTestId("os-groups")).toHaveAttribute(
          "data-ordered-for",
          expected.os,
        );
        expect(await binariesOrder(page)).toEqual(expected.order);
        await expect(page.locator("[data-testid=binaries] section[data-os] h3").first()).toHaveText(
          expected.os === "macos" ? "macOS" : expected.os === "windows" ? "Windows" : "Linux",
        );
        expect(await isDockerAboveBinaries(page)).toBe(true);
        await page.context().close();
      }
    },
  );

  test(
    "WS-07.5 on macOS x86_64 comes first when the browser reports an x86 CPU, aarch64 when arm",
    { tag: "@with-release" },
    async ({ browser }) => {
      const intelPage = await openDownloadPageAs(browser, {
        userAgent: userAgents.macos,
        architecture: "x86",
      });
      await expect(intelPage.getByTestId("os-groups")).toHaveAttribute("data-ordered-for", "macos");
      expect(await binariesOrder(intelPage)).toEqual([
        "macos: x86_64 aarch64",
        "linux: x86_64 aarch64",
        "windows: x86_64",
      ]);
      expect(await isDockerAboveBinaries(intelPage)).toBe(true);
      await intelPage.context().close();

      const armPage = await openDownloadPageAs(browser, {
        userAgent: userAgents.macos,
        architecture: "arm",
      });
      await expect(armPage.getByTestId("os-groups")).toHaveAttribute("data-ordered-for", "macos");
      expect((await binariesOrder(armPage))[0]).toBe("macos: aarch64 x86_64");
      await armPage.context().close();
    },
  );

  test(
    "WS-07.5 an unknown user agent and a page without JavaScript keep the manifest's order",
    { tag: "@with-release" },
    async ({ browser }) => {
      const unknownPage = await openDownloadPageAs(browser, { userAgent: userAgents.unknown });
      await expect(unknownPage.getByTestId("os-groups")).toHaveAttribute(
        "data-ordered-for",
        "unknown",
      );
      expect(await binariesOrder(unknownPage)).toEqual(manifestOrder);
      expect(await isDockerAboveBinaries(unknownPage)).toBe(true);
      await unknownPage.context().close();

      // Without JavaScript a macOS visitor gets the build's order, Docker still above.
      const staticPage = await openDownloadPageAs(browser, {
        userAgent: userAgents.macos,
        isJavaScriptEnabled: false,
      });
      await expect(staticPage.getByTestId("binary-archive")).toHaveCount(archiveAssets.length);
      expect(await staticPage.getByTestId("os-groups").getAttribute("data-ordered-for")).toBeNull();
      expect(await binariesOrder(staticPage)).toEqual(manifestOrder);
      expect(await isDockerAboveBinaries(staticPage)).toBe(true);
      await staticPage.context().close();
    },
  );

  test(
    "WS-07.1 without a release there is no download page",
    { tag: "@without-release" },
    async ({ page }) => {
      const response = await page.goto(`${basePath}/download/`);
      expect(response?.status()).toBe(404);
      await expect(page.getByTestId("download-header")).toHaveCount(0);
    },
  );

  test(
    "WS-07.8 axe finds no violations on /download/ in light and dark",
    { tag: "@with-release" },
    async ({ page }) => {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await page.goto(`${basePath}/download/`);
        await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
        // Everything the page shows is in the scan: the Docker command, every binary and the prompt.
        await expect(page.getByTestId("docker-command")).toBeVisible();
        await expect(page.getByTestId("binary-archive")).toHaveCount(archiveAssets.length);
        await expect(page.getByTestId("install-with-ai-prompt")).toBeVisible();
        // The same WCAG 2.1 A and AA rules as the site's WS-10.2 tests (site.spec.ts).
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        expect(
          results.violations,
          `/download/ ${colorScheme}: ${JSON.stringify(results.violations, null, 2)}`,
        ).toEqual([]);
      }
    },
  );

  test(
    "WS-07.8 the WS-10.1 link check covers /download/, reached from the landing page's Self-host link",
    { tag: "@with-release" },
    async ({ page, request }) => {
      // The landing page links /download/ through its Self-host button.
      await page.goto(`${basePath}/`);
      const selfHostLink = page.locator("section#hero").getByRole("link", { name: "Self-host" });
      expect(
        new URL(await selfHostLink.evaluate((link) => (link as HTMLAnchorElement).href)).pathname,
      ).toBe(`${basePath}/download/`);
      // Every page, /download/ queued as well; links to GitHub's assets stay out of the crawl.
      const visited = await crawlSite(page, request, {
        startPaths: [...siteStartPaths(), `${basePath}/download/`],
        hasApp: false,
      });
      expect([...visited]).toEqual(
        expect.arrayContaining([
          `${basePath}/`,
          `${basePath}/download/`,
          `${basePath}/docs/getting-started/`,
          `${basePath}/changelog/`,
          `${basePath}/llms.txt`,
        ]),
      );
      expectEveryDocsPageVisited(visited);
      expect([...visited].some((path) => path.startsWith(`${basePath}/app/`))).toBe(false);
    },
  );
});
