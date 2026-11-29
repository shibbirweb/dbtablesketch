import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  blogId,
  chooseFileMenuItem,
  openBlogFromTheList,
  withoutFileSystemAccess,
} from "./diagram-files";

/** Renames the open diagram through File > Diagram settings: a real, unsaved change. */
async function renameDiagram(page: Page, diagramName: string) {
  await chooseFileMenuItem(page, "Diagram settings");
  const dialog = page.getByRole("dialog", { name: "Diagram settings" });
  await dialog.getByRole("textbox", { name: "Name" }).fill(diagramName);
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
}

async function saveInBrowser(page: Page) {
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByText("Saved in this browser")).toBeVisible();
}

test.describe("unsaved changes", () => {
  test("Diagram settings renames the diagram; Save keeps the new name", async ({ page }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await renameDiagram(page, "Company blog");
    await expect(page.getByTestId("saved-state")).toContainText("unsaved changes");

    await saveInBrowser(page);
    await expect(page.getByTestId("saved-state")).toHaveText("saved now");
    await page.goto(`${basePath}/`);
    await expect(page.getByRole("list", { name: "Your diagrams" }).getByRole("heading")).toHaveText(
      ["Company blog"],
    );
  });

  test("PG-08.4 leaving the diagram for another page with unsaved changes asks first", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await renameDiagram(page, "Company blog");

    const backToList = page.getByRole("link", { name: "Back to your diagrams" });
    const question = page.getByRole("dialog", { name: "Leave without saving?" });
    await backToList.click();
    await expect(question).toContainText('Your changes to "Company blog" are not saved');
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);
    await question.getByRole("button", { name: "Stay" }).click();
    await expect(question).toBeHidden();
    await expect(page.getByTestId("editor-title")).toHaveText("Company blog");

    await backToList.click();
    await question.getByRole("button", { name: "Save and leave" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Your diagrams" }).getByRole("heading")).toHaveText(
      ["Company blog"],
    );
  });

  test("PG-08.4 Leave without saving drops the changes", async ({ page }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await saveInBrowser(page);
    await renameDiagram(page, "Renamed but not saved");

    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await page
      .getByRole("dialog", { name: "Leave without saving?" })
      .getByRole("button", { name: "Leave without saving" })
      .click();
    await expect(page.getByRole("list", { name: "Your diagrams" }).getByRole("heading")).toHaveText(
      ["Blog"],
    );
  });

  test("PG-08.4 closing the tab with unsaved changes gets the browser's question", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await renameDiagram(page, "Company blog");

    const question = page.waitForEvent("dialog");
    await page.close({ runBeforeUnload: true });
    const dialog = await question;
    expect(dialog.type()).toBe("beforeunload");
    await dialog.dismiss();
  });

  test("no question when every change is saved", async ({ page }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await renameDiagram(page, "Company blog");
    await saveInBrowser(page);
    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
  });
});

test.describe("recovered changes and history", () => {
  test("PG-08.3 a recovery draft is written after a change; reopening after a closed tab offers to restore it", async ({
    page,
    context,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await saveInBrowser(page);
    await renameDiagram(page, "Company blog");
    // The draft is written about a second after the last change.
    await page.waitForTimeout(1_500);
    await page.close({ runBeforeUnload: false });

    const reopened = await context.newPage();
    await reopened.goto(`${basePath}/d/${blogId}`);
    await expect(reopened.getByTestId("editor-title")).toHaveText("Blog");
    const offer = reopened.getByTestId("recovery-offer");
    await expect(offer).toBeVisible();
    await offer.getByRole("button", { name: "Restore changes" }).click();
    await expect(offer).toBeHidden();
    await expect(reopened.getByTestId("editor-title")).toHaveText("Company blog");
    await expect(reopened.getByTestId("saved-state")).toContainText("unsaved changes");
  });

  test("Discard drops the recovered changes", async ({ page, context }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await saveInBrowser(page);
    await renameDiagram(page, "Company blog");
    await page.waitForTimeout(1_500);
    await page.close({ runBeforeUnload: false });

    const reopened = await context.newPage();
    await reopened.goto(`${basePath}/d/${blogId}`);
    const offer = reopened.getByTestId("recovery-offer");
    await offer.getByRole("button", { name: "Discard" }).click();
    await expect(offer).toBeHidden();
    await reopened.reload();
    await expect(reopened.getByTestId("editor-title")).toHaveText("Blog");
    await expect(reopened.getByTestId("recovery-offer")).toBeHidden();
  });

  test("Edit > Undo and Redo undo and redo a rename, and the title follows", async ({ page }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await renameDiagram(page, "Company blog");

    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "Edit" })
      .click();
    await page.getByRole("menuitem", { name: /^Undo/ }).click();
    await expect(page.getByTestId("editor-title")).toHaveText("Blog");

    await page.keyboard.press("ControlOrMeta+Shift+z");
    await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
  });
});

test.describe("one editing tab", () => {
  test("PG-08.6 a diagram already open in another tab opens read-only; Edit here takes over and the first tab turns read-only", async ({
    page,
    context,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await saveInBrowser(page);
    const firstTabBanner = page.getByTestId("read-only-banner");
    await expect(firstTabBanner).toBeHidden();

    const secondTab = await context.newPage();
    await secondTab.goto(`${basePath}/d/${blogId}`);
    await expect(secondTab.getByTestId("editor-title")).toHaveText("Blog");
    const secondTabBanner = secondTab.getByTestId("read-only-banner");
    await expect(secondTabBanner).toContainText("open in another tab, so it is read-only here");
    await secondTab
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "File" })
      .click();
    // Menu items' names end with their shortcut, such as "SaveCtrl+S".
    for (const itemName of [/^Save(?! to file)/, /^Save to file/, /^Diagram settings/]) {
      await expect(secondTab.getByRole("menuitem", { name: itemName })).toHaveAttribute(
        "aria-disabled",
        "true",
      );
    }
    await secondTab.keyboard.press("Escape");
    const axeResults = await new AxeBuilder({ page: secondTab }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);

    await secondTabBanner.getByRole("button", { name: "Edit here" }).click();
    await expect(secondTabBanner).toBeHidden();
    await expect(firstTabBanner).toContainText("open in another tab");

    // And back: the first tab can take editing over again.
    await firstTabBanner.getByRole("button", { name: "Edit here" }).click();
    await expect(firstTabBanner).toBeHidden();
    await expect(secondTabBanner).toBeVisible();
  });
});
