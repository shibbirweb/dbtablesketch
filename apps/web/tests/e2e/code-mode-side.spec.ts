// The code editor's side in Split (CM-01.5, CM-01.6) with the same steps on the design preview and
// the real editor: Preferences puts it left or right of the canvas and leaves the canvas, the
// selection and the cursor as they were, and on the right the divider, Tab and F6 go the way they
// look.
import { expect, test, type Page } from "@playwright/test";

import { boxOf, card, openSample, sides, waitUntilStill } from "./canvas-behavior-pages";
import {
  canvasRegion,
  codeRegion,
  codeScroller,
  codeText,
  divider,
  putCursorBehind,
  readOnlyBadge,
  selectedTableNode,
  showView,
  textAroundCursor,
  zoomText,
} from "./code-mode-pages";
import { closePreferences, openPreferences, preferencesDialog } from "./preferences-pages";
import { openHistoryTab, openVersionPreview } from "./version-pages";

test.use({ viewport: { width: 1600, height: 900 } });

type EditorSide = "Left" | "Right";

const sideChoice = (page: Page) =>
  preferencesDialog(page).getByRole("combobox", { name: "Code editor in Split" });
const rightPanel = (page: Page) => page.locator("[data-editor-region=right-panel]");
const codeWidth = async (page: Page) => Math.round((await boxOf(codeRegion(page))).width);
const canvasWidth = async (page: Page) => Math.round((await boxOf(canvasRegion(page))).width);

async function chooseEditorSide(page: Page, editorSide: EditorSide): Promise<void> {
  await openPreferences(page);
  await sideChoice(page).selectOption(editorSide);
  await closePreferences(page);
}

/** The editor is on this side of the canvas, with its text, and the divider is between them. */
async function expectEditorSide(page: Page, editorSide: EditorSide): Promise<void> {
  await expect(codeText(page)).toContainText(/\S/);
  const code = await boxOf(codeRegion(page));
  const canvas = await boxOf(canvasRegion(page));
  const line = await boxOf(divider(page));
  const [first, second] = editorSide === "Left" ? [code, canvas] : [canvas, code];
  expect(second.x).toBeGreaterThanOrEqual(first.x + first.width);
  expect(Math.abs(line.x + line.width / 2 - second.x)).toBeLessThanOrEqual(2);
}

async function dragDividerBy(page: Page, distance: number): Promise<void> {
  const { x, y, width, height } = await boxOf(divider(page));
  const middle = { x: x + width / 2, y: y + height / 2 };
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await page.mouse.move(middle.x + distance, middle.y, { steps: 5 });
  await page.mouse.up();
}

for (const side of sides) {
  test.describe(`the code editor's side on the ${side} page`, () => {
    test("CM-01.5 Right puts the editor between the canvas and the right panel, and is remembered", async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await expectEditorSide(page, "Left");
      await openPreferences(page);
      await expect(sideChoice(page)).toHaveValue("left");
      // At once, with the dialog still open.
      await sideChoice(page).selectOption("Right");
      await expect
        .poll(async () => (await boxOf(codeRegion(page))).x)
        .toBeGreaterThan((await boxOf(canvasRegion(page))).x);
      await closePreferences(page);
      await expectEditorSide(page, "Right");
      const code = await boxOf(codeRegion(page));
      expect((await boxOf(rightPanel(page))).x).toBeGreaterThanOrEqual(code.x + code.width - 1);

      await openSample(page, side);
      await expectEditorSide(page, "Right");
      await chooseEditorSide(page, "Left");
      await expectEditorSide(page, "Left");
    });

    test("CM-01.5 changing the side keeps the canvas, the selection, the cursor and the scroll", async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await putCursorBehind(page, "\nTable orders ");
      await expect(selectedTableNode(page)).toHaveCount(1);
      await waitUntilStill(card(page, "orders"));
      await canvasRegion(page).evaluate((element) => (element.dataset.keptByTest = "true"));
      const placeOnCanvas = async () => {
        const table = await boxOf(card(page, "orders"));
        const canvas = await boxOf(canvasRegion(page));
        return { x: table.x - canvas.x, y: table.y - canvas.y, width: table.width };
      };
      const scrollTop = () => codeScroller(page).evaluate((element) => element.scrollTop);
      const zoom = await zoomText(page).textContent();
      const placeBefore = await placeOnCanvas();
      const cursorBefore = await textAroundCursor(page);
      const scrollBefore = await scrollTop();
      const widthBefore = await codeWidth(page);
      expect(scrollBefore).toBeGreaterThan(0);

      for (const editorSide of ["Right", "Left"] as const) {
        await chooseEditorSide(page, editorSide);
        await expectEditorSide(page, editorSide);
        await expect(canvasRegion(page)).toHaveAttribute("data-kept-by-test", "true");
        await expect(zoomText(page)).toHaveText(zoom!);
        await expect(selectedTableNode(page)).toHaveCount(1);
        const place = await placeOnCanvas();
        expect(Math.abs(place.x - placeBefore.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(place.y - placeBefore.y)).toBeLessThanOrEqual(1);
        expect(place.width).toBeCloseTo(placeBefore.width, 0);
        expect(await textAroundCursor(page)).toEqual(cursorBefore);
        await expect.poll(scrollTop).toBeCloseTo(scrollBefore, -1);
        expect(await codeWidth(page)).toBe(widthBefore);
      }
    });

    test("CM-01.6 on the right the divider goes where the pointer and the arrow keys point", async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await chooseEditorSide(page, "Right");
      await expectEditorSide(page, "Right");

      await dragDividerBy(page, -1500);
      expect(await canvasWidth(page)).toBe(280);
      await dragDividerBy(page, 1500);
      expect(await codeWidth(page)).toBe(280);
      await dragDividerBy(page, -70);
      expect(await codeWidth(page)).toBe(350);
      const dividerBefore = (await boxOf(divider(page))).x;
      await divider(page).press("ArrowLeft");
      expect(await codeWidth(page)).toBe(366);
      expect((await boxOf(divider(page))).x).toBeLessThan(dividerBefore);
      await divider(page).press("Shift+ArrowRight");
      expect(await codeWidth(page)).toBe(318);

      await openSample(page, side);
      await expectEditorSide(page, "Right");
      expect(await codeWidth(page)).toBe(318);
      await chooseEditorSide(page, "Left");
      await expectEditorSide(page, "Left");
      expect(await codeWidth(page)).toBe(318);
    });

    test("CM-01.6 with the editor on the right F6 and Tab go from left to right", async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await chooseEditorSide(page, "Right");
      await expectEditorSide(page, "Right");

      await page.getByRole("tab", { name: "Tables" }).focus();
      await page.keyboard.press("F6");
      await expect(canvasRegion(page)).toBeFocused();
      await page.keyboard.press("F6");
      await expect(codeText(page)).toBeFocused();
      await page.keyboard.press("F6");
      await expect(rightPanel(page)).toBeFocused();
      await page.keyboard.press("Shift+F6");
      await expect(codeText(page)).toBeFocused();
      await page.keyboard.press("Shift+F6");
      await expect(canvasRegion(page)).toBeFocused();

      // Behind the canvas come the divider, at the editor's left edge, and then the editor.
      await page.keyboard.press("Tab");
      await expect(divider(page)).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(codeRegion(page).locator("button:focus")).toHaveCount(1);
      await divider(page).focus();
      await page.keyboard.press("F6");
      await expect(rightPanel(page)).toBeFocused();
    });

    test("CM-01.5 at 360 px the choice is kept, and used where Split has room again", async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await page.setViewportSize({ width: 360, height: 700 });
      await expect(codeRegion(page)).toHaveCount(0);
      await openPreferences(page);
      await sideChoice(page).selectOption("Right");
      const choice = await boxOf(sideChoice(page));
      expect(choice.x).toBeGreaterThanOrEqual(0);
      expect(choice.x + choice.width).toBeLessThanOrEqual(360);
      await closePreferences(page);
      await expect(canvasRegion(page)).toBeVisible();
      await expect(codeRegion(page)).toHaveCount(0);

      await page.setViewportSize({ width: 1600, height: 900 });
      await expectEditorSide(page, "Right");
    });

    test("CM-01.5 the line between the canvas and the editor is the same on both sides, in both themes", async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      const lineBeside = (edge: "left" | "right") =>
        codeRegion(page).evaluate((region, name) => {
          const style = getComputedStyle(region.parentElement!);
          return [
            style.getPropertyValue(`border-${name}-width`),
            style.getPropertyValue(`border-${name}-color`),
          ];
        }, edge);
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await chooseEditorSide(page, "Left");
        await expectEditorSide(page, "Left");
        const lineOnTheLeft = await lineBeside("right");
        expect(lineOnTheLeft[0]).toBe("1px");
        expect((await lineBeside("left"))[0]).toBe("0px");
        await chooseEditorSide(page, "Right");
        await expectEditorSide(page, "Right");
        expect(await lineBeside("left")).toEqual(lineOnTheLeft);
        expect((await lineBeside("right"))[0]).toBe("0px");
      }
    });
  });
}

test("CM-01.5 a version's page has the editor on the chosen side too", async ({ page }) => {
  await openSample(page, "preview");
  await chooseEditorSide(page, "Right");
  await openHistoryTab(page);
  const versionPage = await openVersionPreview(page, "First draft");
  await showView(versionPage, "Split");
  await expect(readOnlyBadge(versionPage)).toHaveText("Read only");
  await expectEditorSide(versionPage, "Right");
});
