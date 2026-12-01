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
    const question = page.getByRole("dialog", { name: "Save changes before leaving?" });
    await backToList.click();
    await expect(question).toContainText('Your changes to "Company blog" are not saved');
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toBeHidden();
    await expect(page.getByTestId("editor-title")).toHaveText("Company blog");

    await backToList.click();
    await question.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Your diagrams" }).getByRole("heading")).toHaveText(
      ["Company blog"],
    );
  });

  test("PG-08.4 Don't save drops the changes", async ({ page }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await saveInBrowser(page);
    await renameDiagram(page, "Renamed but not saved");

    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    await page
      .getByRole("dialog", { name: "Save changes before leaving?" })
      .getByRole("button", { name: "Don't save" })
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

/** The two ways back to the diagram list (PG-08.7): File > Close and the top bar logo. */
const waysBackToTheList = [
  {
    wayName: "File > Close",
    goBack: (page: Page) => chooseFileMenuItem(page, "Close"),
  },
  {
    wayName: "the top bar logo",
    goBack: (page: Page) => page.getByRole("link", { name: "Back to your diagrams" }).click(),
  },
];

async function expectTheDiagramList(page: Page, diagramNames: string[]) {
  await expect(page).toHaveURL(new RegExp(`${basePath}/$`));
  await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Your diagrams" }).getByRole("heading")).toHaveText(
    diagramNames,
  );
}

test.describe("close a diagram", () => {
  for (const { wayName, goBack } of waysBackToTheList) {
    test(`PG-08.7 ${wayName} with unsaved changes asks first: Cancel stays with the changes kept, Save saves and goes back to the list`, async ({
      page,
    }) => {
      await withoutFileSystemAccess(page);
      await openBlogFromTheList(page);
      await renameDiagram(page, "Company blog");

      const question = page.getByRole("dialog", { name: "Save changes before leaving?" });
      await goBack(page);
      await expect(question).toContainText('Your changes to "Company blog" are not saved');
      for (const buttonName of ["Cancel", "Don't save", "Save"]) {
        await expect(question.getByRole("button", { name: buttonName, exact: true })).toBeVisible();
      }
      await question.getByRole("button", { name: "Cancel" }).click();
      await expect(question).toBeHidden();
      await expect(page).toHaveURL(new RegExp(`${basePath}/d/${blogId}$`));
      await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
      await expect(page.getByTestId("saved-state")).toContainText("unsaved changes");

      await goBack(page);
      await question.getByRole("button", { name: "Save", exact: true }).click();
      await expectTheDiagramList(page, ["Company blog"]);
    });

    test(`PG-08.7 ${wayName} with Don't save goes back to the list without saving`, async ({
      page,
    }) => {
      await withoutFileSystemAccess(page);
      await openBlogFromTheList(page);
      await saveInBrowser(page);
      await renameDiagram(page, "Renamed but not saved");

      await goBack(page);
      await page
        .getByRole("dialog", { name: "Save changes before leaving?" })
        .getByRole("button", { name: "Don't save" })
        .click();
      await expectTheDiagramList(page, ["Blog"]);
    });

    test(`PG-08.7 ${wayName} with every change saved goes back to the list at once and closes the diagram`, async ({
      page,
    }) => {
      await withoutFileSystemAccess(page);
      await openBlogFromTheList(page);
      await renameDiagram(page, "Company blog");
      await saveInBrowser(page);

      await goBack(page);
      await expectTheDiagramList(page, ["Company blog"]);
      await expect(page.getByRole("dialog")).toBeHidden();

      // The closed diagram let go of its editing lock, so opening it again edits it here.
      await page.getByRole("link", { name: /Company blog/ }).click();
      await expect(page.getByTestId("editor-title")).toHaveText("Company blog");
      await expect(page.getByTestId("saved-state")).toHaveText(/^saved/);
      await expect(page.getByTestId("read-only-banner")).toBeHidden();
    });
  }

  test("PG-08.7 the top bar logo shows a Back to your diagrams tooltip on hover and on keyboard focus", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);

    const logo = page.getByRole("link", { name: "Back to your diagrams" });
    const tooltip = page.locator("[data-slot=tooltip-content]");
    await logo.hover();
    await expect(tooltip).toHaveText("Back to your diagrams");
    await page.mouse.move(600, 400);
    await expect(tooltip).toBeHidden();

    await logo.focus();
    await expect(tooltip).toHaveText("Back to your diagrams");
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);
  });

  test("PG-08.7 File > Close is the last item of the File menu and has no shortcut", async ({
    page,
  }) => {
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page);
    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "File" })
      .click();
    await expect(page.getByRole("menuitem").last()).toHaveText("Close");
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
    // Axe would otherwise find the menu while it is still closing.
    await expect(secondTab.getByRole("menu")).toBeHidden();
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
