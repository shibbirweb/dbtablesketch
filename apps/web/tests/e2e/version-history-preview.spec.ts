// Version history's screens on the design preview, whose versions are kept in memory: tagging, the
// list with its keys and menu, deleting and restoring (VH-01.1, VH-02.1, VH-02.3, VH-02.4, VH-04.1).
import { expect, test, type Page } from "@playwright/test";

import { openSample } from "./canvas-behavior-pages";
import { goOfflineAfterPrefetch } from "./offline-pages";
import { expectVersionPage, versionBar } from "./version-pages";

const history = (page: Page) => page.getByRole("tabpanel", { name: "History" });
const versionList = (page: Page) => history(page).getByRole("list", { name: "Versions" });
const versionNames = (page: Page) => versionList(page).locator("[data-version-name]");
const versionRow = (page: Page, versionName: string) =>
  versionList(page).getByRole("button", { name: new RegExp(`^${versionName}, tagged `) });
const tagButton = (page: Page) => history(page).getByRole("button", { name: "Tag a version" });
const tagDialog = (page: Page) => page.getByRole("dialog", { name: "Tag a version" });
const groups = (page: Page) => page.locator("[data-group-region]");

async function chooseFileMenuItem(page: Page, itemName: string) {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File", exact: true })
    .click();
  await page.getByRole("menuitem", { name: itemName }).click();
}

async function openHistory(page: Page) {
  await openSample(page, "preview");
  await chooseFileMenuItem(page, "Version history");
  await expect(versionNames(page)).toHaveText(["Reviewed with the team", "First draft"]);
}

async function chooseVersionItem(page: Page, versionName: string, itemName: string) {
  await versionRow(page, versionName).press("Shift+F10");
  await page.getByRole("menuitem", { name: itemName }).click();
}

test.describe("version history on the design preview", () => {
  test.use({ viewport: { width: 1600, height: 1000 } });

  test("VH-01.1 the panel's button, File and the command palette open Tag a version, and Tag lists it first", async ({
    page,
  }) => {
    await openHistory(page);
    await tagButton(page).click();
    const dialog = tagDialog(page);
    const nameField = dialog.getByLabel("Name");
    const tag = dialog.getByRole("button", { name: "Tag", exact: true });
    await expect(nameField).toBeFocused();
    await expect(tag).toBeDisabled();
    await nameField.fill("   ");
    await expect(tag).toBeDisabled();
    await nameField.fill("a".repeat(101));
    await expect(dialog.getByRole("alert")).toHaveText("The name can have at most 100 characters.");
    await expect(tag).toBeDisabled();
    await nameField.fill("  Release 1  ");
    await dialog.getByLabel("Note").fill("n".repeat(2001));
    await expect(dialog.getByRole("alert")).toHaveText(
      "The note can have at most 2000 characters.",
    );
    await expect(tag).toBeDisabled();
    await dialog.getByLabel("Note").fill("Shipped to everyone");
    await tag.click();
    await expect(dialog).toHaveCount(0);
    await expect(versionNames(page)).toHaveText([
      "Release 1",
      "Reviewed with the team",
      "First draft",
    ]);
    await expect(versionList(page).getByText("Shipped to everyone")).toBeVisible();

    // With the panel closed too, and with empty fields again.
    await page.getByRole("button", { name: "Close the right panel" }).click();
    await chooseFileMenuItem(page, "Tag a version");
    await expect(nameField).toHaveValue("");
    await expect(dialog.getByLabel("Note")).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    await page.keyboard.press("ControlOrMeta+k");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await palette.getByRole("combobox").fill("tag a version");
    await expect(palette.getByRole("option").first()).toContainText("Tag a version");
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
  });

  test("VH-01.1 Cancel and Escape tag nothing", async ({ page }) => {
    await openHistory(page);
    const dialog = tagDialog(page);
    for (const leave of [
      () => dialog.getByRole("button", { name: "Cancel" }).click(),
      () => page.keyboard.press("Escape"),
    ]) {
      await tagButton(page).click();
      await dialog.getByLabel("Name").fill("Not tagged");
      await leave();
      await expect(dialog).toHaveCount(0);
      await expect(versionNames(page)).toHaveText(["Reviewed with the team", "First draft"]);
    }
  });

  test("VH-02.1 a long name and note wrap inside the panel", async ({ page }) => {
    await openHistory(page);
    await tagButton(page).click();
    await tagDialog(page).getByLabel("Name").fill("a".repeat(100));
    await tagDialog(page).getByLabel("Note").fill("n".repeat(500));
    await tagDialog(page).getByRole("button", { name: "Tag", exact: true }).click();
    await expect(versionNames(page)).toHaveCount(3);
    const overflow = await versionList(page).evaluate(
      (list) => list.scrollWidth - list.clientWidth,
    );
    expect(overflow).toBe(0);
  });

  test("VH-02.4 one Tab stop, the arrow keys, Enter and the menu keys", async ({ page }) => {
    await openHistory(page);
    const newest = versionRow(page, "Reviewed with the team");
    const oldest = versionRow(page, "First draft");
    await tagButton(page).focus();
    await page.keyboard.press("Tab");
    await expect(newest).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(oldest).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(oldest).toBeFocused();
    await page.keyboard.press("Home");
    await expect(newest).toBeFocused();
    await page.keyboard.press("End");
    await expect(oldest).toBeFocused();
    // The list is left with one Tab and entered again where it was left.
    await page.keyboard.press("Shift+Tab");
    await expect(tagButton(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(oldest).toBeFocused();

    await page.keyboard.press("Shift+F10");
    await expect(page.getByRole("menuitem")).toHaveText([
      "Open preview",
      "Restore",
      "Compare with current",
      "Delete version",
    ]);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(oldest).toBeFocused();

    // Enter opens the version's page in a new tab (VH-03.1), here on the sample as it ships.
    const opening = page.context().waitForEvent("page");
    await page.keyboard.press("Enter");
    const versionPage = await opening;
    await expect(versionPage).toHaveURL(/\/d\/online-shop\/versions\/first-draft$/);
    await expectVersionPage(versionPage, "First draft");
    await expect(versionBar(versionPage).getByRole("link", { name: "Restore" })).toBeVisible();
  });

  test("VH-02.3 a version's menu opens from its button and a right-click, and Delete version asks first", async ({
    page,
  }) => {
    await openHistory(page);
    await versionRow(page, "First draft").hover();
    await history(page).getByRole("button", { name: "Actions for version First draft" }).click();
    await expect(page.getByRole("menuitem", { name: "Delete version" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);

    await versionRow(page, "Reviewed with the team").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Delete version" }).click();
    const question = page.getByRole("dialog", {
      name: 'Delete version "Reviewed with the team"?',
    });
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toHaveCount(0);
    await expect(versionNames(page)).toHaveCount(2);
    await expect(versionRow(page, "Reviewed with the team")).toBeFocused();
  });

  test("VH-02.4 after a deletion the focus is on the next version, then on Tag a version", async ({
    page,
  }) => {
    await openHistory(page);
    const confirmDelete = page
      .getByRole("dialog")
      .getByRole("button", { name: "Delete version", exact: true });
    await chooseVersionItem(page, "Reviewed with the team", "Delete version");
    await confirmDelete.click();
    await expect(versionNames(page)).toHaveText(["First draft"]);
    await expect(versionRow(page, "First draft")).toBeFocused();

    await chooseVersionItem(page, "First draft", "Delete version");
    await confirmDelete.click();
    await expect(history(page)).toContainText("No versions yet.");
    await expect(tagButton(page)).toBeFocused();

    // Tagging from the empty tab replaces its button by the list, which then has the focus.
    await tagButton(page).press("Enter");
    await tagDialog(page).getByLabel("Name").fill("Fresh start");
    await page.keyboard.press("Enter");
    await expect(versionRow(page, "Fresh start")).toBeFocused();
  });

  test("VH-04.1 Restore asks, tags the current diagram first when checked, and is one undo step", async ({
    page,
  }) => {
    await openHistory(page);
    await expect(groups(page).first()).toBeVisible();
    const question = page.getByRole("dialog", { name: "Restore First draft?" });
    const tagFirst = question.getByRole("checkbox", { name: "Tag the current diagram first" });

    await chooseVersionItem(page, "First draft", "Restore");
    await expect(question).toContainText("The diagram is replaced by this version.");
    await expect(tagFirst).toBeChecked();
    await tagFirst.uncheck();
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toHaveCount(0);
    await expect(groups(page).first()).toBeVisible();
    await expect(versionNames(page)).toHaveCount(2);

    // Checked again each time it opens.
    await chooseVersionItem(page, "First draft", "Restore");
    await expect(tagFirst).toBeChecked();
    await question.getByRole("button", { name: "Restore" }).click();
    await expect(groups(page)).toHaveCount(0);
    await expect(versionNames(page)).toHaveText([
      "Before restoring First draft",
      "Reviewed with the team",
      "First draft",
    ]);
    await expect(question).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(groups(page).first()).toBeVisible();

    await chooseVersionItem(page, "First draft", "Restore");
    await tagFirst.uncheck();
    await question.getByRole("button", { name: "Restore" }).click();
    await expect(groups(page)).toHaveCount(0);
    await expect(versionNames(page)).toHaveCount(3);
  });

  test("PG-10.2 the History tab and Tag a version work with the network gone", async ({ page }) => {
    await openSample(page, "preview");
    const failedRequestUrls = await goOfflineAfterPrefetch(page);
    await chooseFileMenuItem(page, "Version history");
    await tagButton(page).click();
    await tagDialog(page).getByLabel("Name").fill("Offline");
    await page.keyboard.press("Enter");
    await expect(versionNames(page).first()).toHaveText("Offline");
    expect(failedRequestUrls).toEqual([]);
  });
});
