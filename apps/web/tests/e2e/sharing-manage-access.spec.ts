// Share and Manage access in the design preview (SH-02, DM-09): `?show=sharing` shows the online
// shop as a diagram on a server. The server build runs the same steps in
// tests/server/sharing-manage-access.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { openSnapshotDialog } from "./snapshot-link-pages";
import {
  accessDialog,
  checkBadgeOpensManageAccess,
  checkNewLink,
  checkPublicAndPrivate,
  checkShareMenuOfAPrivateDiagram,
  checkSharingByKeyboard,
  checkSharingWithAxe,
  checkViewAccessInSettings,
  openManageAccess,
  publicBadge,
  shareButton,
  sharingThemes,
} from "./manage-access-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

async function openPreview(page: Page): Promise<void> {
  await page.goto(`${basePath}/d/online-shop?show=sharing`);
  await expect(shareButton(page)).toBeVisible();
}

test("SH-02.1 the preview's Share menu says why a private diagram has no link", async ({
  page,
}) => {
  await openPreview(page);
  await checkShareMenuOfAPrivateDiagram(page);
});

test("SH-02.2 SH-02.3 DM-09.1 the preview goes public, copies its link and goes private", async ({
  page,
}) => {
  await openPreview(page);
  await checkPublicAndPrivate(page);
});

test("DM-09.2 the preview's Public badge opens Manage access", async ({ page }) => {
  await openPreview(page);
  await checkBadgeOpensManageAccess(page);
});

test("SH-02.4 the preview asks before a new link", async ({ page }) => {
  await openPreview(page);
  await checkNewLink(page);
});

test("SH-02.5 the preview's Diagram settings have View access, which is no undo step", async ({
  page,
}) => {
  await openPreview(page);
  await checkViewAccessInSettings(page);
});

test("SH-02.6 the preview's sharing works by keyboard", async ({ page }) => {
  await openPreview(page);
  await checkSharingByKeyboard(page);
});

for (const theme of sharingThemes) {
  test(`SH-02.6 axe finds nothing on the preview's sharing, ${theme.colorScheme}`, async ({
    page,
  }) => {
    await openPreview(page);
    await checkSharingWithAxe(page, theme);
  });
}

test("SH-02.2 on a phone Share is in the top bar and Manage access fits", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await openPreview(page);
  await openManageAccess(page);
  const box = await accessDialog(page).boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(360);
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("SH-02.1 without ?show=sharing the static build's preview shares only a snapshot link", async ({
  page,
}) => {
  await page.goto(`${basePath}/d/online-shop`);
  await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
  await openSnapshotDialog(page);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(publicBadge(page)).toHaveCount(0);
});
