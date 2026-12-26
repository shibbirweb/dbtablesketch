// The steps of switching to another diagram (NV-08), for the static build's specs and the server's.
import { expect, type Locator, type Page } from "@playwright/test";

import { fileMenuButton } from "./saving-editor-pages";

/** Opens File > Switch diagram and waits for its last item. */
export async function openSwitchDiagram(page: Page): Promise<void> {
  await fileMenuButton(page).click();
  await page.getByRole("menuitem", { name: "Switch diagram" }).click();
  await expect(allDiagramsItem(page)).toBeVisible();
}

export const allDiagramsItem = (page: Page): Locator =>
  page.getByRole("menuitem", { name: "All diagrams" });

/** The diagrams of the open submenu, in order. */
export const switchChoices = (page: Page): Locator => page.locator("[data-switch-diagram]");

/** File > Switch diagram > the diagram. */
export async function switchToDiagram(page: Page, diagramId: string): Promise<void> {
  await openSwitchDiagram(page);
  await page.locator(`[data-switch-diagram="${diagramId}"]`).click();
}

const palette = (page: Page): Locator => page.getByRole("dialog", { name: "Command palette" });

/** Opens the command palette with Ctrl/Cmd+K and types a search. */
export async function searchInPalette(page: Page, search: string): Promise<void> {
  await page.keyboard.press("ControlOrMeta+k");
  await expect(palette(page).getByRole("combobox")).toBeFocused();
  await palette(page).getByRole("combobox").fill(search);
}

export const paletteOptions = (page: Page): Locator => palette(page).getByRole("option");

/** A group's heading in the palette's results. */
export const paletteGroup = (page: Page, groupName: string): Locator =>
  palette(page).getByRole("listbox").getByText(groupName, { exact: true });

/** The question before unsaved changes are left (PG-08.7). */
export const leaveQuestion = (page: Page): Locator =>
  page.getByRole("dialog", { name: "Save changes before leaving?" });
