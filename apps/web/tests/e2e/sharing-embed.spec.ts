// The embed and its dialog in the design preview (SH-03.1, SH-03.2). The server build runs the same
// steps in tests/server/sharing-embed.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  checkEmbedCanBeLookedAt,
  checkEmbedCannotBeEdited,
  checkEmbedFitsASmallFrame,
  checkEmbedFollowsTheSystemTheme,
  checkSnippetIsCopied,
  embedDialog,
  expectEmbed,
  openEmbedDialog,
  openInApp,
} from "./embed-pages";
import {
  accessChoice,
  accessDialog,
  allowClipboard,
  expectNoAxeViolations,
  openManageAccess,
  shareButton,
  shownLink,
} from "./manage-access-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const embedAddress = `${basePath}/design-preview/shared-view/embed`;

test.use({ viewport: { width: 1600, height: 1000 } });

async function openPreviewEmbed(page: Page): Promise<void> {
  await page.goto(embedAddress);
  await expectEmbed(page.mainFrame(), "Online shop");
}

/** The preview's editor with a public diagram; returns the link of its shared view. */
async function openPublicPreview(page: Page): Promise<string> {
  await page.goto(`${basePath}/d/online-shop?show=sharing`);
  await openManageAccess(page);
  await accessChoice(page, "Public").check();
  const link = await shownLink(page);
  await page.keyboard.press("Escape");
  await expect(accessDialog(page)).toHaveCount(0);
  return link;
}

test("SH-03.2 the preview's embed is the canvas and its bar, and is only looked at", async ({
  page,
}) => {
  await openPreviewEmbed(page);
  await checkEmbedCanBeLookedAt(page, page.mainFrame());
  await checkEmbedCannotBeEdited(page, page.mainFrame());
  await expect(openInApp(page.mainFrame())).toHaveAttribute("target", "_blank");
  await expect(openInApp(page.mainFrame())).toHaveAttribute(
    "href",
    `${basePath}/design-preview/shared-view`,
  );
});

test("SH-03.2 the preview's embed fits a small frame and follows the system's theme", async ({
  page,
}) => {
  await openPreviewEmbed(page);
  await checkEmbedFollowsTheSystemTheme(page, page.mainFrame());
  await checkEmbedFitsASmallFrame(page, page.mainFrame());
});

test("SH-03.2 axe finds nothing on the preview's embed", async ({ page }) => {
  await openPreviewEmbed(page);
  await expectNoAxeViolationsInBothThemes(page, "the embed");
});

test("SH-03.1 the preview's Embed dialog shows the embed and copies its HTML", async ({ page }) => {
  await allowClipboard(page);
  const link = await openPublicPreview(page);
  await openEmbedDialog(page, "Online shop");
  await checkSnippetIsCopied(
    page,
    `<iframe src="${link.replace("/s/", "/embed/")}" title="Online shop" width="100%" height="600" style="border: 0" allow="fullscreen" allowfullscreen></iframe>`,
  );
  await page.keyboard.press("Escape");
  await expect(embedDialog(page)).toHaveCount(0);
  await expect(shareButton(page)).toBeFocused();
});

test("SH-03.1 the preview's Embed dialog fits a phone, and axe finds nothing on it", async ({
  page,
}) => {
  await openPublicPreview(page);
  await openEmbedDialog(page, "Online shop");
  await expectNoAxeViolations(page, "the Embed dialog");
  await page.setViewportSize({ width: 360, height: 700 });
  const box = await embedDialog(page).boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(360);
  const overflow = await embedDialog(page).evaluate(
    (dialog) => dialog.scrollWidth - dialog.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
