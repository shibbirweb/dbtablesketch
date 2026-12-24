// Share > Copy as Markdown in the design preview (SH-04.1). The server build runs the same steps in
// tests/server/sharing-image.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  accessChoice,
  accessDialog,
  allowClipboard,
  expectNoAxeViolations,
  openManageAccess,
  shownLink,
} from "./manage-access-pages";
import { checkMarkdownIsCopied, markdownDialog, openMarkdownDialog } from "./markdown-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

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

test("SH-04.1 the preview's Copy as Markdown copies the link and the image with the link", async ({
  page,
}) => {
  await allowClipboard(page);
  const link = await openPublicPreview(page);
  await openMarkdownDialog(page);
  await checkMarkdownIsCopied(page, link, "Online shop");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`SH-04.1 Copy as Markdown fits a phone, and axe finds nothing on it, ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openPublicPreview(page);
    await openMarkdownDialog(page);
    await expectNoAxeViolations(page, `Copy as Markdown (${colorScheme})`);
    await page.setViewportSize({ width: 360, height: 700 });
    const box = await markdownDialog(page).boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(360);
    const overflow = await markdownDialog(page).evaluate(
      (dialog) => dialog.scrollWidth - dialog.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
