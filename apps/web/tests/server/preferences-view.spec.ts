// The server build's Preferences (CV-25.1, D2 of the canvas-lines-and-detail plan): File >
// Preferences opens in the editor with only the View section, since the server is the only save
// place, and its Optimized view switch and the code editor's side in Split (CM-01.5) are remembered
// in this browser.
import type { Page } from "@playwright/test";

import { openOnlineShop, openOnlineShopFromServer } from "./diagram-steps";
import { expect, test } from "./server-fixture";

const preferencesDialog = (page: Page) => page.getByRole("dialog", { name: "Preferences" });
const optimizedViewSwitch = (page: Page) =>
  preferencesDialog(page).getByRole("switch", { name: "Optimized view" });

const codeEditorSide = (page: Page) =>
  preferencesDialog(page).getByRole("combobox", { name: "Code editor in Split" });

async function openPreferences(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: /^Preferences\.\.\./ }).click();
  await expect(preferencesDialog(page)).toBeVisible();
}

test("CV-25.1 CM-01.5 the server editor's Preferences shows only the View section", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await openPreferences(page);
  const dialog = preferencesDialog(page);
  await expect(dialog.getByRole("heading", { name: "View" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Saving" })).toHaveCount(0);
  await expect(dialog.getByLabel("New diagrams are saved", { exact: true })).toHaveCount(0);
  await expect(dialog.getByText("Autosave diagrams in the browser or a linked file")).toHaveCount(
    0,
  );
  await expect(optimizedViewSwitch(page)).not.toBeChecked();

  await expect(codeEditorSide(page)).toHaveValue("left");

  await optimizedViewSwitch(page).check();
  await codeEditorSide(page).selectOption("Right");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toBeHidden();

  await openOnlineShop(page);
  await openPreferences(page);
  await expect(optimizedViewSwitch(page)).toBeChecked();
  await expect(codeEditorSide(page)).toHaveValue("right");
});
