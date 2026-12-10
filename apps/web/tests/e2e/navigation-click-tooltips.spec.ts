// Info tooltips open on click and keyboard activation, not only on hover (NV-06.1): the linked
// file next to the diagram name, and the comment icons on a table card, on the design preview and
// on the real editor. Each test opens its own page.
import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { card, openSample, sides, type Side } from "./canvas-behavior-pages";
import { chooseDeviceFile, putDeviceFile, useDeviceFiles } from "./device-files";
import { blogFileText, blogId, saveAsDialog } from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import { fakeFolderWindow } from "./folder-window";

/** The tooltips on the page, rendered beside their trigger. */
const tooltip = (page: Page) => page.locator('[data-slot="tooltip-content"]');

/** Links the open diagram to a file so the top bar shows the linked file badge. */
async function linkAFile(page: Page, side: Side): Promise<void> {
  if (side === "preview") {
    await fakeFolderWindow(page, { folderName: "Projects" });
    await page.goto(`${basePath}/d/online-shop`);
    await expect(page.locator("[data-table-node]").first()).toBeVisible();
    await page.keyboard.press("ControlOrMeta+Shift+s");
    await saveAsDialog(page).getByLabel("File name").fill("orders");
    await saveAsDialog(page).getByLabel("File name").press("Enter");
    await expect(page.getByTestId("linked-file")).toHaveText("Projects/orders.dbts.json");
    return;
  }
  await useDeviceFiles(page);
  await page.goto(`${basePath}/`);
  await putDeviceFile(page, "blog.dbts.json", blogFileText);
  await chooseDeviceFile(page, "open", "blog.dbts.json");
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${blogId}$`));
  await expect(page.getByTestId("linked-file")).toHaveText("blog.dbts.json");
}

test.use({ storageState: autosaveOffStorageState(appOrigin) });

for (const side of sides) {
  test.describe(`on the ${side === "preview" ? "design preview" : "real editor"}`, () => {
    test("NV-06.1 the linked file's tooltip opens on click and on Enter", async ({ page }) => {
      await linkAFile(page, side);
      const badge = page.getByTestId("linked-file");

      await badge.click();
      await expect(tooltip(page)).toContainText("Save writes");
      await badge.click();
      await expect(tooltip(page)).toBeHidden();

      await page.mouse.move(0, 0);
      await badge.focus();
      await page.keyboard.press("Escape");
      await expect(tooltip(page)).toBeHidden();
      await page.keyboard.press("Enter");
      await expect(tooltip(page)).toContainText("Save writes");
      await page.keyboard.press("Space");
      await expect(tooltip(page)).toBeHidden();
      await page.keyboard.press("Space");
      await expect(tooltip(page)).toContainText("Save writes");
      await page.keyboard.press("Escape");
      await expect(tooltip(page)).toBeHidden();
    });

    test("NV-06.1 a comment icon on a table card opens its comment on click and on Enter", async ({
      page,
    }) => {
      await openSample(page, side);
      // The issues panel, open by default, narrows the canvas so the users card's right end (its
      // comment icons) is clipped on the real editor; reaching a clipped icon scrolls the canvas,
      // and that scroll closes the tooltip. Closing the panel puts the whole card in view.
      await page.getByRole("button", { name: "Close the issues panel" }).click();
      await expect(page.getByRole("complementary", { name: "Issues" })).toBeHidden();
      const users = card(page, "users");
      await expect(users.locator("[data-table-comment-icon]")).toBeInViewport({ ratio: 1 });
      const before = await users.boundingBox();

      const tableIcon = users.locator("[data-table-comment-icon]");
      await tableIcon.click();
      await expect(tooltip(page)).toContainText("People who can sign in and order");
      expect(await users.boundingBox()).toEqual(before);
      await expect(users).not.toHaveClass(/ring-2/);
      await tableIcon.click();
      await expect(tooltip(page)).toBeHidden();

      // Tab reaches a column's comment icon, and Enter opens its comment.
      await page.mouse.move(0, 0);
      const emailIcon = users
        .locator("[data-column-comment-icon]")
        .filter({ visible: true })
        .first();
      await emailIcon.focus();
      await expect(emailIcon).toBeFocused();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Enter");
      await expect(tooltip(page)).toContainText("Used to sign in; stored lowercase");
      await page.keyboard.press("Escape");
      await expect(tooltip(page)).toBeHidden();
    });
  });
}
