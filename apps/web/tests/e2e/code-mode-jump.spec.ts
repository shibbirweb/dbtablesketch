// Jumps between the code and the canvas (CM-07) with the same steps on the design preview and the
// real editor: a selected table is found in the code, the cursor's block is selected on the canvas,
// and neither starts the other again.
import { expect, test, type Page } from "@playwright/test";

import {
  boxOf,
  card,
  clickHeader,
  header,
  openSample,
  sides,
  waitUntilStill,
} from "./canvas-behavior-pages";
import {
  canvasRegion,
  codeRegion,
  codeScroller,
  codeText,
  putCursorBehind,
  selectedTableNode,
  showView,
  textAroundCursor,
  viewButton,
  zoomText,
} from "./code-mode-pages";

test.use({ viewport: { width: 1800, height: 900 } });

/** The cursor is at a table's name, whose line is in sight. */
async function expectCursorAtTable(page: Page, tableName: string): Promise<void> {
  await expect
    .poll(() => textAroundCursor(page))
    .toEqual(["Table ", expect.stringMatching(new RegExp(`^${tableName}\\b`))]);
  await expect(
    codeRegion(page).locator(".cm-line", { hasText: new RegExp(`^Table ${tableName}\\b`) }),
  ).toBeInViewport();
}

const scrollTopOf = (page: Page) => codeScroller(page).evaluate((element) => element.scrollTop);

/** Whether the middle of a table's header is on the canvas's part of the page. */
async function isOnCanvas(page: Page, tableId: string): Promise<boolean> {
  if ((await header(page, tableId).count()) === 0) {
    return false;
  }
  const table = await boxOf(header(page, tableId));
  const canvas = await boxOf(canvasRegion(page));
  const x = table.x + table.width / 2;
  const y = table.y + table.height / 2;
  return (
    x >= canvas.x && x <= canvas.x + canvas.width && y >= canvas.y && y <= canvas.y + canvas.height
  );
}

for (const side of sides) {
  test.describe(`jumps between the code and the canvas on the ${side} page`, () => {
    test(`CM-07.1 a table clicked on the canvas or in the Tables list is found in the code (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await clickHeader(page, "users");
      await expectCursorAtTable(page, "users");
      await expect(codeText(page)).not.toBeFocused();

      const item = page.locator("[data-table-item='suppliers']");
      await item.getByText("suppliers", { exact: true }).first().click();
      await expectCursorAtTable(page, "suppliers");
      await expect(codeText(page)).not.toBeFocused();
      await expect(viewButton(page, "Split")).toHaveAttribute("aria-pressed", "true");
    });

    test(`CM-07.1 a click on the selected table goes to its block again (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await clickHeader(page, "users");
      await expectCursorAtTable(page, "users");
      const line = codeRegion(page).locator(".cm-line", { hasText: /^Table users\b/ });
      const end = await codeScroller(page).evaluate((element) => {
        element.scrollTop = element.scrollTop > 400 ? 0 : element.scrollHeight;
        return element.scrollTop;
      });
      await expect.poll(() => scrollTopOf(page)).toBe(end);
      // The editor keeps the cursor's line on the page, out of sight.
      await expect(line).not.toBeInViewport();
      await clickHeader(page, "users");
      await expect(line).toBeInViewport();
    });

    test(`CM-07.1 Show in code opens Split at the table and focuses the editor (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const showInCode = async (tableId: string) => {
        await header(page, tableId).click({ button: "right" });
        await page.getByRole("menuitem", { name: "Show in code" }).click();
      };
      await showInCode("users");
      await expect(viewButton(page, "Split")).toHaveAttribute("aria-pressed", "true");
      await expectCursorAtTable(page, "users");
      await expect(codeText(page)).toBeFocused();
      // Also with the editor there already, once the menu is gone.
      await showInCode("user_profiles");
      await expectCursorAtTable(page, "user_profiles");
      await expect(page.getByRole("menu")).toHaveCount(0);
      await expect(codeText(page)).toBeFocused();
      await page.keyboard.press("End");
      await expect.poll(async () => (await textAroundCursor(page))[1]).toBe("");
    });

    test(`CM-07.2 the cursor in a table's block selects it and pans to it once, at the same zoom (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      const zoom = await zoomText(page).textContent();
      expect(await isOnCanvas(page, "suppliers")).toBe(false);
      await putCursorBehind(page, "Table suppliers");
      await expect.poll(() => isOnCanvas(page, "suppliers")).toBe(true);
      await expect(selectedTableNode(page)).toHaveCount(1);
      await expect(card(page, "suppliers")).toBeVisible();
      await expect(zoomText(page)).toHaveText(zoom!);
      await expect(codeText(page)).toBeFocused();
      // The selection it made does not move the cursor to the name.
      expect((await textAroundCursor(page))[0]).toBe("Table suppliers");

      // Panned away, the canvas stays while the cursor moves in the block.
      await waitUntilStill(card(page, "suppliers"));
      const before = await boxOf(card(page, "suppliers"));
      const canvas = await boxOf(canvasRegion(page));
      await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
      await page.mouse.wheel(0, 150);
      await expect.poll(async () => (await boxOf(card(page, "suppliers"))).y).not.toBe(before.y);
      await waitUntilStill(card(page, "suppliers"));
      const panned = await boxOf(card(page, "suppliers"));
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await page.waitForTimeout(500);
      expect(await boxOf(card(page, "suppliers"))).toEqual(panned);
    });

    test(`CM-07.2 the cursor in a Ref selects its relationship (${side})`, async ({ page }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await clickHeader(page, "users");
      await expectCursorAtTable(page, "users");
      await putCursorBehind(page, "\nRef");
      await expect(page.getByRole("dialog", { name: /^Relationship/ })).toBeVisible();
      await expect(selectedTableNode(page)).toHaveCount(0);
      expect((await textAroundCursor(page))[0]).toBe("Ref");
      await expect(codeText(page)).toBeFocused();
    });
  });
}
