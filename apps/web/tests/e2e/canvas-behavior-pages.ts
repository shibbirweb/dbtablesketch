// The two canvases the behavior tests drive with the same steps (canvas-behavior.spec.ts,
// selection.spec.ts): the design preview on its online shop sample, and the real editor on the
// same sample's fixture at 100%, with the diagram near the canvas's top left as in the preview.
import { expect, type Locator, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  closeIssuesPanel,
  openFixtureFile,
  readFixture,
  type SampleId,
} from "./design-parity-pages";
import { withoutFileSystemAccess } from "./diagram-files";

export type Side = "preview" | "real";
export const sides: Side[] = ["preview", "real"];

/** The table count in the status bar both editors share: the real canvas draws only what is in view. */
export const tableCount = (page: Page) => page.getByTestId("status-bar");
export const card = (page: Page, tableId: string) => page.locator(`[data-table-node="${tableId}"]`);

/**
 * Opens a sample on one side: the online shop (PostgreSQL) unless the blog (MySQL) is asked
 * for.
 */
export async function openSample(
  page: Page,
  side: Side,
  sampleId: SampleId = "online-shop",
): Promise<void> {
  const { diagram } = readFixture(sampleId);
  if (side === "preview") {
    await page.goto(`${basePath}/d/${sampleId}`);
  } else {
    // At 100%, like the preview, with the diagram's top left near the canvas's.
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
    await openFixtureFile(page, sampleId);
  }
  const tableTotal = diagram.schema.tables.length;
  await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal} tables`));
  await expect(card(page, sampleId === "blog" ? "users" : "audit_events")).toBeVisible();
}

/**
 * Hides the minimap and closes the Issues panel, so nothing covers the sample's lower right
 * tables (products, reviews, payments). On the real canvas's view at 100% the minimap lies over
 * products' header and the panel over reviews and payments, and a click there waits for as long
 * as they do. The key comes first: closing the panel leaves the focus on its button.
 */
export async function uncoverLowerRightTables(page: Page): Promise<void> {
  await expect(page.locator("[data-minimap]")).toHaveCount(1);
  await page.keyboard.press("Alt+m");
  await expect(page.locator("[data-minimap]")).toHaveCount(0);
  await closeIssuesPanel(page);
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
  // A limit of its own, so a header under something else fails here, by name, and not as a test
  // that ran out of time.
  await header(page, tableId).click({ position: { x: 40, y: 12 }, modifiers, timeout: 10_000 });
}

/**
 * An element's box on screen. The real canvas draws only the tables near the view, so one that is
 * not drawn fails within 5 seconds, by its locator (the table's id), not at the test's time limit.
 */
export async function boxOf(locator: Locator) {
  const box = await locator.boundingBox({ timeout: 5_000 });
  if (!box) {
    throw new Error(`${locator} is not on screen`);
  }
  return box;
}

/**
 * A spot on empty canvas, on screen: no table, group header, note, line, popup or control under it
 * (a group's tinted area counts as empty canvas, as on both pages it lets the pointer through).
 */
export async function emptyCanvasPoint(page: Page): Promise<{ x: number; y: number }> {
  const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
  const point = await page.evaluate((box) => {
    const headers = [...document.querySelectorAll("[data-group-header]")].map((header) =>
      header.getBoundingClientRect(),
    );
    for (let y = box.y + 80; y < box.y + box.height - 80; y += 9) {
      for (let x = box.x + 20; x < box.x + box.width - 20; x += 9) {
        const element = document.elementFromPoint(x, y);
        const isOnHeader = headers.some(
          (header) =>
            x >= header.left && x <= header.right && y >= header.top && y <= header.bottom,
        );
        if (
          element &&
          !isOnHeader &&
          !element.closest(
            "[data-table-node], [data-group-region], [data-note-node], .svelte-flow__node, svg, [role=toolbar], [role=dialog], button, aside",
          )
        ) {
          return { x, y };
        }
      }
    }
    return null;
  }, canvasBox);
  if (!point) {
    throw new Error("No empty spot on the canvas");
  }
  return point;
}

/** A line's hit path on either page. */
export const lineHitPath = (page: Page, relationshipId: string) =>
  page.locator(
    `[data-relationship-hit="${relationshipId}"], [data-relationship-hit-area="${relationshipId}"]`,
  );

/** A line as drawn on either page: the group around its hit path, its ends and its path. */
export const drawnLine = (page: Page, relationshipId: string) =>
  page
    .locator("g")
    .filter({ has: lineHitPath(page, relationshipId) })
    .last();

/** A point on a line, `share` of the way along it, in page pixels. */
export async function linePoint(
  page: Page,
  relationshipId: string,
  share = 0.5,
): Promise<{ x: number; y: number }> {
  return lineHitPath(page, relationshipId).evaluate((element, wantedShare) => {
    const path = element as SVGPathElement;
    const point = path.getPointAtLength(path.getTotalLength() * wantedShare);
    const matrix = path.getScreenCTM()!;
    return {
      x: point.x * matrix.a + point.y * matrix.c + matrix.e,
      y: point.x * matrix.b + point.y * matrix.d + matrix.f,
    };
  }, share);
}

/**
 * A point on a line where the line itself is on top (not one of a selected line's handles, the
 * popup or a table), in page pixels.
 */
export async function exposedLinePoint(
  page: Page,
  relationshipId: string,
): Promise<{ x: number; y: number }> {
  for (let share = 0.1; share < 0.95; share += 0.05) {
    const point = await linePoint(page, relationshipId, share);
    const isOnTop = await lineHitPath(page, relationshipId).evaluate(
      (element, { x, y }) => document.elementFromPoint(x, y) === element,
      point,
    );
    if (isOnTop) {
      return point;
    }
  }
  throw new Error(`No point on ${relationshipId} is on top`);
}

export const groupHeader = (page: Page, groupId: string) =>
  page.locator(`[data-group-header="${groupId}"]`);
export const groupRegion = (page: Page, groupId: string) =>
  page.locator(`[data-group-region="${groupId}"]`);
export const note = (page: Page, noteId: string) => page.locator(`[data-note-node="${noteId}"]`);

/**
 * A point on a group's header, on screen, where nothing else (a line, a table) lies on top, so a
 * press there reaches the header on both pages.
 */
export async function groupHeaderPoint(
  page: Page,
  groupId: string,
): Promise<{ x: number; y: number }> {
  await expect(groupHeader(page, groupId)).toBeVisible();
  const point = await page.evaluate((wantedGroupId) => {
    const header = document.querySelector(`[data-group-header="${wantedGroupId}"]`);
    const box = header?.getBoundingClientRect();
    if (!box) {
      return null;
    }
    for (let x = box.left + 30; x < box.right - 10; x += 7) {
      const y = box.top + box.height / 2;
      const element = document.elementFromPoint(x, y);
      if (element?.closest("[data-group-header]") === header && !element.closest("input")) {
        return { x, y };
      }
    }
    return null;
  }, groupId);
  if (!point) {
    throw new Error(`No free point on the header of group ${groupId}`);
  }
  return point;
}

/** Waits until an element stops moving (a view that glides to a located object). */
export async function waitUntilStill(locator: Locator): Promise<void> {
  let last = "";
  await expect
    .poll(async () => {
      const now = JSON.stringify(await locator.boundingBox());
      const isStill = now === last;
      last = now;
      return isStill;
    })
    .toBe(true);
}

/** A selected group's palette toggle and its toolbar (the real canvas draws them in its front layer). */
export const groupToggle = (page: Page, groupId: string) =>
  page.locator(`button[data-group-controls="${groupId}"]`);
export const groupToolbar = (page: Page, groupId: string) =>
  page.locator(`[role="toolbar"][data-group-controls="${groupId}"]`);

export function columnRowOnCanvas(page: Page, tableId: string, columnId: string): Locator {
  return page.locator(`[data-table-node="${tableId}"] [data-column-row="${columnId}"]`);
}

/** The middle of an element, in page pixels. */
export async function centerOf(locator: Locator): Promise<{ x: number; y: number }> {
  const box = (await locator.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Drags from a column's connection point (its right handle) to a point. */
export async function dragFromColumn(
  page: Page,
  tableId: string,
  columnId: string,
  to: { x: number; y: number },
) {
  const row = columnRowOnCanvas(page, tableId, columnId);
  await row.hover();
  const handle = await centerOf(row.locator(".svelte-flow__handle-right"));
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}
