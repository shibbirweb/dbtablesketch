// The docs of a public diagram and the docs embed in the design preview (DC-06), and that the static
// build has neither. The server build runs the same steps in tests/server/docs-public.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  checkEmbeddedDocs,
  checkEmbeddedDocsFitASmallFrame,
  checkSharedDocs,
  chooseDocsInEmbedDialog,
  docsHeading,
} from "./docs-public-pages";
import { onlineShopDiagram, openSavedDocs } from "./docs-pages";
import { checkSnippetIsCopied, openEmbedDialog } from "./embed-pages";
import {
  accessChoice,
  allowClipboard,
  expectNoAxeViolations,
  openManageAccess,
  shownLink,
} from "./manage-access-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const sharedView = `${basePath}/design-preview/shared-view`;
const sharedDocs = `${sharedView}/docs`;
const embeddedDocs = `${sharedView}/embed/docs`;

test.use({ viewport: { width: 1600, height: 1000 } });

test("DC-06.1 the preview's shared view leads to its docs and back", async ({ page }) => {
  await page.goto(sharedView);
  await checkSharedDocs(page, { sharedView, docs: sharedDocs });
});

test("DC-06.3 the preview's docs embed has its pages and search, and nothing else", async ({
  page,
}) => {
  await page.goto(embeddedDocs);
  await checkEmbeddedDocs(page, page.mainFrame(), { docs: embeddedDocs, inAppDocs: sharedDocs });
  await checkEmbeddedDocsFitASmallFrame(page, page.mainFrame());
});

test("DC-06.1 DC-06.3 axe finds nothing on the preview's shared docs and docs embed", async ({
  page,
}) => {
  for (const [address, where] of [
    [`${sharedDocs}/orders`, "the shared docs"],
    [`${embeddedDocs}/orders`, "the docs embed"],
  ] as const) {
    await page.goto(address);
    await expect(docsHeading(page.mainFrame(), "orders")).toBeVisible();
    await expectNoAxeViolationsInBothThemes(page, where);
  }
});

test("DC-06.3 SH-03.1 the preview's Embed dialog offers Docs, with their preview and HTML", async ({
  page,
}) => {
  await allowClipboard(page);
  await page.goto(`${basePath}/d/online-shop?show=sharing`);
  await openManageAccess(page);
  await accessChoice(page, "Public").check();
  const link = await shownLink(page);
  await page.keyboard.press("Escape");
  await openEmbedDialog(page, "Online shop");
  await chooseDocsInEmbedDialog(page);
  await expectNoAxeViolations(page, "the Embed dialog with Docs");
  await checkSnippetIsCopied(
    page,
    `<iframe src="${link.replace("/s/", "/embed/")}/docs" title="Online shop" width="100%" height="600" style="border: 0" allow="fullscreen" allowfullscreen></iframe>`,
  );
});

test("DC-06.4 in the static build the docs have no Share and no Embed", async ({ page }) => {
  await openSavedDocs(page, onlineShopDiagram);
  await expect(page.getByRole("button", { name: /share|embed/i })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /share|embed/i })).toHaveCount(0);
  for (const path of ["/s/anything/docs", "/s/anything/docs/orders", "/embed/anything/docs"]) {
    await page.goto(`${basePath}${path}`);
    await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  }
});

test("DC-06.3 the docs of a table in a schema named embed keep what the browser stores", async ({
  page,
}) => {
  await openSavedDocs(page, onlineShopDiagram);
  await page.evaluate(() => localStorage.setItem("mode-watcher-mode", "dark"));
  await page.goto(`${basePath}/d/${onlineShopDiagram.id}/docs/embed/orders`);
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  expect(await page.evaluate(() => localStorage.getItem("mode-watcher-mode"))).toBe("dark");
});
