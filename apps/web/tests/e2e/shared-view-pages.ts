// Steps of the shared view (SH-01.5), shared by the design preview and the server build.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

import { clickHeader } from "./canvas-behavior-pages";
import {
  drawnTables,
  expectVersionCanBeLookedAt,
  expectVersionCannotBeEdited,
} from "./version-pages";

export const sharedName = (page: Page) => page.getByTestId("shared-diagram-name");
export const sharedMessage = (page: Page) => page.getByTestId("shared-message");
export const tablePanel = (page: Page) => page.getByRole("region", { name: "Selected table" });
export const openInEditor = (page: Page) => page.getByRole("link", { name: "Open in editor" });

export async function expectSharedView(page: Page, diagramName: string): Promise<void> {
  await expect(sharedName(page)).toHaveText(diagramName);
  await expect(drawnTables(page).first()).toBeVisible();
  await expect(page.getByTestId("drawing-progress")).toHaveCount(0);
}

/** The sentence alone: no name, canvas, bar, link or button of the app (SH-03.7). */
export async function expectNotShared(page: Page): Promise<void> {
  await expect(sharedMessage(page)).toHaveText("This diagram is not shared.");
  await expect(page.getByRole("main")).toHaveText("This diagram is not shared.");
  await expect(drawnTables(page)).toHaveCount(0);
  for (const role of ["banner", "navigation", "link", "button"] as const) {
    await expect(page.getByRole(role)).toHaveCount(0);
  }
}

/** The online shop is looked at and nothing of it can be edited (SH-01.5). */
export async function expectSharedShopIsReadOnly(page: Page): Promise<void> {
  await expectVersionCanBeLookedAt(page, "orders");
  await expectVersionCannotBeEdited(page, ["users", "orders"]);
  await expect(page.getByRole("button", { name: /^(Share|Save|File|Edit)$/ })).toHaveCount(0);
  await expect(page.getByTestId("saved-state")).toHaveCount(0);
}

/** A selected table's details show as text, with nothing to type in, choose or check (SH-01.5). */
export async function expectTablePanelWithoutInputs(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(tablePanel(page)).toHaveCount(0);
  await page.keyboard.press("Shift+1");
  await clickHeader(page, "orders");
  await expect(tablePanel(page).getByRole("heading", { name: "orders" })).toBeVisible();
  const statusColumn = tablePanel(page).locator('[data-shared-column="status"]');
  await expect(statusColumn).toContainText("pending, paid, shipped or cancelled");
  await expect(tablePanel(page).locator('[data-shared-column="id"]')).toContainText("primary key");
  await expect(tablePanel(page).locator('[data-shared-column="user_id"]')).toContainText(
    "foreign key",
  );
  await expect(tablePanel(page).locator("input, select, textarea, [contenteditable]")).toHaveCount(
    0,
  );
  await expect(tablePanel(page).getByRole("button")).toHaveCount(1);

  await clickHeader(page, "users");
  await expect(tablePanel(page)).toContainText("People who can sign in and order");
  await tablePanel(page).getByRole("button", { name: "Close the selected table" }).click();
  await expect(tablePanel(page)).toHaveCount(0);
}

/** On a phone the page does not scroll sideways, and the panel leaves the canvas's controls. */
export async function expectFitsAPhone(page: Page): Promise<void> {
  await page.setViewportSize({ width: 360, height: 700 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("Shift+1");
  await clickHeader(page, "orders");
  await expect(tablePanel(page)).toBeVisible();
  const controls = page.getByRole("toolbar", { name: "Canvas controls" });
  await controls.getByRole("button", { name: "Fit to view" }).click();
  for (const part of [tablePanel(page), controls]) {
    const box = await part.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(360);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(700);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
}

/** axe with every default rule, in light and dark. */
export async function expectNoAxeViolationsInBothThemes(page: Page, where: string): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("html")).toHaveClass(
      colorScheme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b)/,
    );
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations, `${where} (${colorScheme}): ${JSON.stringify(violations, null, 2)}`).toEqual(
      [],
    );
  }
}
