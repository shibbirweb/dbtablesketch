// The Download page (WS-07) on D2's fixture builds: `with-release` shows the beta of
// scripts/fixtures/releases/beta-with-manifest.json, `without-release` has no release.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import type { ReleasesFixture } from "../../scripts/fetch-shown-release";
import { basePath } from "../../playwright.config";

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
      const isDockerFirst = await page.evaluate(() => {
        const docker = document.querySelector('[data-testid="docker-command"]');
        const binaries = document.querySelector('[data-testid="binaries"]');
        if (docker === null || binaries === null) {
          return false;
        }
        return Boolean(docker.compareDocumentPosition(binaries) & Node.DOCUMENT_POSITION_FOLLOWING);
      });
      expect(isDockerFirst).toBe(true);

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
    "WS-07.1 without a release there is no download page",
    { tag: "@without-release" },
    async ({ page }) => {
      const response = await page.goto(`${basePath}/download/`);
      expect(response?.status()).toBe(404);
      await expect(page.getByTestId("download-header")).toHaveCount(0);
    },
  );
});
