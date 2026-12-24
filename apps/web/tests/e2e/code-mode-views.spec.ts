// Canvas, Code and Split (CM-01, CM-02) with the same steps on the design preview and the real
// editor: the switch, the divider, what is kept, the menus, and that nothing of the editor loads
// before it is shown.
import { expect, test, type Page } from "@playwright/test";

import {
  boxOf,
  card,
  clickHeader,
  openSample,
  sides,
  waitUntilStill,
} from "./canvas-behavior-pages";
import {
  canvasRegion,
  codeRegion,
  codeScroller,
  codeText,
  divider,
  selectedTableNode,
  showView,
  viewButton,
  zoomText,
} from "./code-mode-pages";

test.use({ viewport: { width: 1600, height: 900 } });

/** A class name only CodeMirror's own code has, as in scripts/bundle-size.ts. */
const codeEditorMark = "cm-lineNumbers";

/** The scripts the page has loaded that hold CodeMirror; a live list. */
function recordCodeEditorScripts(page: Page): string[] {
  const scriptUrls: string[] = [];
  page.on("response", async (response) => {
    if (/\.js$/.test(new URL(response.url()).pathname)) {
      const script = await response.text().catch(() => "");
      if (script.includes(codeEditorMark)) {
        scriptUrls.push(response.url());
      }
    }
  });
  return scriptUrls;
}

async function openViewMenu(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "View" })
    .click();
}

for (const side of sides) {
  test.describe(`the views on the ${side} page`, () => {
    test("CM-01.1 CM-02.1 Split shows the DBML left of the canvas, right of the left panel", async ({
      page,
    }) => {
      await openSample(page, side);
      await expect(viewButton(page, "Canvas")).toHaveAttribute("aria-pressed", "true");
      await showView(page, "Split");
      await expect(viewButton(page, "Canvas")).toHaveAttribute("aria-pressed", "false");
      await expect(codeText(page)).toContainText("Enum fulfillment_status {");
      await expect(codeRegion(page).locator(".code-keyword").first()).toHaveText("Enum");
      const leftPanel = await boxOf(page.getByRole("complementary", { name: "Left panel" }));
      const code = await boxOf(codeRegion(page));
      const canvas = await boxOf(canvasRegion(page));
      expect(code.x).toBeGreaterThanOrEqual(leftPanel.x + leftPanel.width - 1);
      expect(canvas.x).toBeGreaterThanOrEqual(code.x + code.width);
    });

    test("CM-01.2 the divider drags, each side keeps 280 px, and the width is remembered", async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      const dragDividerBy = async (distance: number) => {
        const { x, y, width, height } = await boxOf(divider(page));
        const middle = { x: x + width / 2, y: y + height / 2 };
        await page.mouse.move(middle.x, middle.y);
        await page.mouse.down();
        await page.mouse.move(middle.x + distance, middle.y, { steps: 5 });
        await page.mouse.up();
      };
      const codeWidth = async () => (await boxOf(codeRegion(page))).width;

      await dragDividerBy(1500);
      expect(Math.round((await boxOf(canvasRegion(page))).width)).toBe(280);
      await dragDividerBy(-1500);
      expect(Math.round(await codeWidth())).toBe(280);
      await dragDividerBy(70);
      expect(Math.round(await codeWidth())).toBe(350);
      await divider(page).press("ArrowRight");
      expect(Math.round(await codeWidth())).toBe(366);

      await openSample(page, side);
      await expect(codeText(page)).toContainText("Enum");
      expect(Math.round(await codeWidth())).toBe(366);
    });

    test("CM-01.3 hiding the editor keeps the canvas, and Split brings the cursor and scroll back", async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await page.keyboard.press("-");
      await waitUntilStill(card(page, "users"));
      const zoom = await zoomText(page).textContent();
      await showView(page, "Split");
      await codeScroller(page).evaluate((element) => (element.scrollTop = 900));
      await expect(codeText(page)).toContainText("Table ");
      const codeBox = await boxOf(codeScroller(page));
      await page.mouse.click(codeBox.x + 200, codeBox.y + 200);
      const activeLine = codeRegion(page).locator(".cm-activeLineGutter").first();
      const lineNumber = await activeLine.textContent();
      expect(Number(lineNumber)).toBeGreaterThan(20);
      const scrollTop = await codeScroller(page).evaluate((element) => element.scrollTop);

      await page.getByRole("button", { name: "Hide the code editor" }).click();
      await expect(codeRegion(page)).toHaveCount(0);
      await expect(viewButton(page, "Canvas")).toHaveAttribute("aria-pressed", "true");
      await expect(zoomText(page)).toHaveText(zoom!);
      await expect(selectedTableNode(page)).toHaveCount(1);

      await showView(page, "Split");
      await expect(activeLine).toHaveText(lineNumber!);
      await expect
        .poll(() => codeScroller(page).evaluate((element) => element.scrollTop))
        .toBeCloseTo(scrollTop, -1);
    });

    test("CM-02.2 Code takes the canvas's place, and coming back changes nothing", async ({
      page,
    }) => {
      await openSample(page, side);
      const savedState = page.getByTestId("saved-state");
      await waitUntilStill(card(page, "users"));
      const savedBefore = await savedState.textContent();
      const tableBefore = await boxOf(card(page, "users"));
      await showView(page, "Code");
      await expect(canvasRegion(page)).toHaveCount(0);
      await expect(savedState).toHaveText(savedBefore!);
      await showView(page, "Canvas");
      await waitUntilStill(card(page, "users"));
      const tableAfter = await boxOf(card(page, "users"));
      expect(Math.abs(tableAfter.x - tableBefore.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(tableAfter.y - tableBefore.y)).toBeLessThanOrEqual(1);
      expect(tableAfter.width).toBeCloseTo(tableBefore.width, 0);
      await expect(savedState).toHaveText(savedBefore!);
      await page
        .getByRole("navigation", { name: "Menu" })
        .getByRole("button", { name: "Edit" })
        .click();
      await expect(page.getByRole("menuitem", { name: /^Undo/ })).toBeDisabled();
    });

    test("CM-02.3 the View menu and the palette list the views, and the chosen one is remembered", async ({
      page,
    }) => {
      await openSample(page, side);
      await openViewMenu(page);
      const menuItem = (name: string) => page.getByRole("menuitemcheckbox", { name });
      await expect(menuItem("Canvas view")).toBeChecked();
      await expect(menuItem("Split view")).not.toBeChecked();
      await menuItem("Code view").click();
      await expect(page.getByRole("menu")).toHaveCount(0);
      await expect(viewButton(page, "Code")).toHaveAttribute("aria-pressed", "true");
      await expect(canvasRegion(page)).toHaveCount(0);

      await page.keyboard.press("ControlOrMeta+k");
      const palette = page.getByRole("dialog", { name: "Command palette" });
      await palette.getByRole("combobox").fill("split view");
      await page.keyboard.press("Enter");
      await expect(palette).toHaveCount(0);
      await expect(viewButton(page, "Split")).toHaveAttribute("aria-pressed", "true");

      await openSample(page, side, "blog");
      await expect(viewButton(page, "Split")).toHaveAttribute("aria-pressed", "true");
      await expect(codeText(page)).toContainText("Table ");
    });

    test("CM-01.4 a first load in Canvas view loads nothing of the code editor", async ({
      page,
    }) => {
      const codeEditorScripts = recordCodeEditorScripts(page);
      await openSample(page, side);
      await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
      await page.waitForLoadState("networkidle");
      expect(codeEditorScripts).toEqual([]);
      await showView(page, "Split");
      await expect.poll(() => codeEditorScripts.length).toBeGreaterThan(0);
    });

    test("CM-02.3 a phone is offered Canvas and Code, and shows the canvas for Split", async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await page.setViewportSize({ width: 390, height: 800 });
      await expect(codeRegion(page)).toHaveCount(0);
      await expect(canvasRegion(page)).toBeVisible();
      await openViewMenu(page);
      await expect(page.getByRole("menuitemcheckbox", { name: "Split view" })).toBeDisabled();
      await page.getByRole("menuitemcheckbox", { name: "Code view" }).click();
      await expect(codeText(page)).toContainText("Enum");
      await expect(canvasRegion(page)).toHaveCount(0);
    });
  });
}
