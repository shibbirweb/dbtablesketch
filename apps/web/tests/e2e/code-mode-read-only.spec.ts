// The code editor on diagrams that cannot be changed (CM-02.4): a file of a newer app and a
// version's page show their text, say Read only and take no typing.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { openSample } from "./canvas-behavior-pages";
import { canvasRegion, codeText, readOnlyBadge, showView } from "./code-mode-pages";
import { withoutFileSystemAccess } from "./diagram-files";
import { drawnTables, openHistoryTab, openVersionPreview } from "./version-pages";

const newerFile = new URL(
  "../../../../packages/file-format/fixtures/newer/blog-version-9.dbts.json",
  import.meta.url,
);

/** Types in the editor and expects its text as it was. */
async function expectTypingDoesNothing(page: Page): Promise<void> {
  const textBefore = await codeText(page).innerText();
  await codeText(page).click();
  await page.keyboard.type("Table mine");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("ControlOrMeta+x");
  expect(await codeText(page).innerText()).toBe(textBefore);
}

test("CM-02.4 a file of a newer app shows its code read-only", async ({ page }) => {
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (
    await chooser
  ).setFiles({
    name: "blog.dbts.json",
    mimeType: "application/json",
    buffer: readFileSync(newerFile),
  });
  await expect(page.locator("[data-table-node]")).toHaveCount(2);
  const savedState = page.getByTestId("saved-state");
  const savedBefore = await savedState.textContent();
  await showView(page, "Code");
  await expect(readOnlyBadge(page)).toHaveText("Read only");
  await expect(codeText(page)).toHaveAttribute("aria-readonly", "true");
  await expectTypingDoesNothing(page);
  await expect(savedState).toHaveText(savedBefore!);
});

test("CM-02.4 a version's page shows its code read-only and remembers nothing", async ({
  page,
}) => {
  await openSample(page, "preview");
  await openHistoryTab(page);
  const versionPage = await openVersionPreview(page, "First draft");
  const layoutOf = () =>
    versionPage.evaluate(() => localStorage.getItem("dbtablesketch.editor-layout"));
  const layoutBefore = await layoutOf();
  await showView(versionPage, "Split");
  await expect(readOnlyBadge(versionPage)).toHaveText("Read only");
  await expectTypingDoesNothing(versionPage);
  await expect(drawnTables(versionPage).first()).toBeVisible();
  await showView(versionPage, "Code");
  await expect(canvasRegion(versionPage)).toHaveCount(0);
  await showView(versionPage, "Canvas");
  await expect(drawnTables(versionPage).first()).toBeVisible();
  expect(await layoutOf()).toBe(layoutBefore);
});
