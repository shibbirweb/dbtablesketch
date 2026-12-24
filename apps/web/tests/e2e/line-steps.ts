// How relationship lines look and what sets it, on the design preview and the real editor: their
// color (RL-13), notation (RL-10.1) and labels (RL-10.3).
import { expect, type Page } from "@playwright/test";

import { drawnLine, exposedLinePoint } from "./canvas-behavior-pages";
import { openDiagramSettings } from "./diagram-settings-steps";

/** The drawn path of a line (not its wide hit path). */
export const linePath = (page: Page, relationshipId: string) =>
  drawnLine(page, relationshipId).locator("path.relationship-line");

export const lineStroke = (page: Page, relationshipId: string) =>
  linePath(page, relationshipId).evaluate((path) => getComputedStyle(path).stroke);

export const lineStrokeWidth = (page: Page, relationshipId: string) =>
  linePath(page, relationshipId).evaluate((path) =>
    Number.parseFloat(getComputedStyle(path).strokeWidth),
  );

/** The color a theme token resolves to now, as the browser computes it (`rgb(...)`). */
export function tokenColor(page: Page, token: string): Promise<string> {
  return page.evaluate((tokenName) => {
    const probe = document.createElement("span");
    probe.style.color = `var(${tokenName})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, token);
}

export const lineColorChoice = (page: Page) => page.locator("[data-line-color-choice]");

/** Selects the line and opens the popup's expanded options (the popup remembers them open). */
export async function openLineOptions(page: Page, relationshipId: string) {
  const point = await exposedLinePoint(page, relationshipId);
  await page.mouse.click(point.x, point.y);
  const optionsButton = page.locator("[aria-controls=relationship-popup-details]");
  await expect(optionsButton).toBeVisible();
  if ((await optionsButton.getAttribute("aria-expanded")) !== "true") {
    await optionsButton.click();
  }
  await expect(lineColorChoice(page)).toBeVisible();
}

/** File > Diagram settings > Line notation: Labels, applied. */
export async function useLabelsNotation(page: Page) {
  const dialog = await openDiagramSettings(page);
  await dialog
    .getByRole("group", { name: "Line notation" })
    .getByRole("radio", { name: /^Labels/ })
    .check();
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(dialog).toBeHidden();
}

/** Picks what every line is labelled with in the More canvas options menu (RL-10.3). */
export async function labelLines(
  page: Page,
  name: "No labels" | "Kind (1:1, N:1)" | "Constraint name",
) {
  await page.getByRole("button", { name: "More canvas options" }).click();
  const item = page.getByRole("menuitemradio", { name });
  await item.click();
  await expect(item).toBeHidden();
}

/** A line's label. */
export const lineLabel = (page: Page, relationshipId: string) =>
  page.locator(`[data-line-label="${relationshipId}"]`);
