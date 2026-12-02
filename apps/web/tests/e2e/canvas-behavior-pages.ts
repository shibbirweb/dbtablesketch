// The two canvases the behavior tests drive with the same steps (canvas-behavior.spec.ts,
// selection.spec.ts): the design preview on its online shop sample, and the real editor on the
// same sample's fixture at 100%, with the diagram near the canvas's top left as in the preview.
import { expect, type Locator, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { openFixtureFile, readFixture } from "./design-parity-pages";
import { withoutFileSystemAccess } from "./diagram-files";

export type Side = "preview" | "real";
export const sides: Side[] = ["preview", "real"];

/** The table count in the status bar both editors share: the real canvas draws only what is in view. */
export const tableCount = (page: Page) => page.getByTestId("status-bar");
export const card = (page: Page, tableId: string) => page.locator(`[data-table-node="${tableId}"]`);

export async function openSample(page: Page, side: Side): Promise<void> {
  if (side === "preview") {
    await page.goto(`${basePath}/d/online-shop`);
  } else {
    // At 100%, like the preview, with the diagram's top left near the canvas's.
    const { diagram } = readFixture("online-shop");
    const positions = Object.values(diagram.layout.tables);
    const view = {
      x: 48 - Math.min(...positions.map((position) => position.x)),
      y: 72 - Math.min(...positions.map((position) => position.y)),
      zoom: 1,
    };
    await page.addInitScript(
      ({ key, savedView }) => localStorage.setItem(key, JSON.stringify(savedView)),
      { key: `dbtablesketch.viewport.${diagram.id}`, savedView: view },
    );
    await withoutFileSystemAccess(page);
    await openFixtureFile(page, "online-shop");
  }
  await expect(tableCount(page)).toContainText(/(^|\D)17 tables/);
  await expect(card(page, "audit_events")).toBeVisible();
}

export const header = (page: Page, tableId: string) => card(page, tableId).locator(".table-header");
export const selectedTables = (page: Page) => page.getByRole("region", { name: "Selected tables" });
export const lines = (page: Page) =>
  page.locator("[data-relationship-hit], [data-relationship-hit-area]");
export const tableNames = (page: Page) =>
  page.locator("[data-table-node] [data-testid=table-name]");

export async function clickHeader(
  page: Page,
  tableId: string,
  modifiers: ("Shift" | "ControlOrMeta")[] = [],
) {
  await header(page, tableId).click({ position: { x: 40, y: 12 }, modifiers });
}

export async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error("The element is not on screen");
  }
  return box;
}
