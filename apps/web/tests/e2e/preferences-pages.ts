// The Preferences dialog on the design preview and on the real editor.
import { expect, type Page } from "@playwright/test";

export const preferencesDialog = (page: Page) => page.getByRole("dialog", { name: "Preferences" });

export async function openPreferences(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: /^Preferences\.\.\./ }).click();
  await expect(preferencesDialog(page)).toBeVisible();
}

export async function closePreferences(page: Page): Promise<void> {
  await preferencesDialog(page).getByRole("button", { name: "Done" }).click();
  await expect(preferencesDialog(page)).toBeHidden();
}
