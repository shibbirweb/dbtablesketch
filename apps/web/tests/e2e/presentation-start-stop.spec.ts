// Presentation mode starts and stops the same way on both canvases (CV-20.1, CV-20.9): Present
// shows the canvas alone with the presentation bar, the selection cleared and the diagram fitted;
// Escape or Stop presenting brings the editor back as it was; the bar's full screen toggle enters
// and leaves full screen, and stopping leaves it.
import { expect, test, type Page } from "@playwright/test";

import { boxOf, clickHeader, openSample, selectedTables, sides } from "./canvas-behavior-pages";
import { readFixture } from "./design-parity-pages";

const presentationBar = (page: Page) => page.getByRole("toolbar", { name: "Presentation tools" });
const leftPanel = (page: Page) => page.getByRole("tablist", { name: "Left panel" });
const issuesPanel = (page: Page) => page.getByRole("complementary", { name: "Issues" });
const presentButton = (page: Page) => page.getByRole("button", { name: "Present", exact: true });

/** Which panels are open, to check presenting brings them back as they were. */
async function openPanels(page: Page) {
  return { left: await leftPanel(page).count(), issues: await issuesPanel(page).count() };
}

/** What presenting hides: the top bar, both panels, the status bar and the canvas toolbars. */
async function expectEditorHidden(page: Page) {
  await expect(page.getByTestId("editor-title")).toHaveCount(0);
  await expect(leftPanel(page)).toHaveCount(0);
  await expect(issuesPanel(page)).toHaveCount(0);
  await expect(page.getByTestId("status-bar")).toHaveCount(0);
  await expect(page.getByRole("toolbar", { name: "Canvas tools" })).toHaveCount(0);
  await expect(page.getByRole("toolbar", { name: "Canvas controls" })).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Minimap" })).toHaveCount(0);
}

/** The editor around the canvas, back after presenting. */
async function expectEditorShown(page: Page, panelsBefore: { left: number; issues: number }) {
  await expect(presentationBar(page)).toHaveCount(0);
  await expect(page.getByTestId("editor-title")).toBeVisible();
  await expect(page.getByTestId("status-bar")).toBeVisible();
  await expect(page.getByRole("toolbar", { name: "Canvas tools" })).toBeVisible();
  await expect(page.getByRole("toolbar", { name: "Canvas controls" })).toBeVisible();
  await expect(leftPanel(page)).toHaveCount(panelsBefore.left);
  await expect(issuesPanel(page)).toHaveCount(panelsBefore.issues);
  await expect(page.getByRole("button", { name: "Canvas", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
}

/** Every table of the sample is drawn inside the canvas once the fit has settled. */
async function expectDiagramFitted(page: Page) {
  const tableTotal = readFixture("online-shop").diagram.schema.tables.length;
  const canvasBox = await boxOf(page.getByRole("region", { name: "Diagram canvas" }));
  await expect
    .poll(
      async () => {
        const cardBoxes = await page
          .locator("[data-table-node]")
          .evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().toJSON()));
        const insideCount = cardBoxes.filter(
          (box: DOMRect) =>
            box.left >= canvasBox.x - 1 &&
            box.top >= canvasBox.y - 1 &&
            box.right <= canvasBox.x + canvasBox.width + 1 &&
            box.bottom <= canvasBox.y + canvasBox.height + 1,
        ).length;
        return insideCount;
      },
      { timeout: 10_000 },
    )
    .toBe(tableTotal);
}

for (const side of sides) {
  test.describe(`presentation start and stop (${side})`, () => {
    test("CV-20.1 Present shows the canvas alone, clears the selection and fits; Escape returns", async ({
      page,
    }) => {
      await openSample(page, side);
      await clickHeader(page, "users");
      await clickHeader(page, "orders", ["Shift"]);
      await expect(selectedTables(page).getByRole("heading")).toHaveText("2 tables selected");
      const panelsBefore = await openPanels(page);
      expect(panelsBefore.left).toBe(1);

      await presentButton(page).click();
      await expect(presentationBar(page)).toBeVisible();
      await expectEditorHidden(page);
      await expectDiagramFitted(page);

      await page.keyboard.press("Escape");
      await expectEditorShown(page, panelsBefore);
      await expect(selectedTables(page)).toHaveCount(0);
    });

    test("CV-20.1 Stop presenting returns to the editor with its panels as they were", async ({
      page,
    }) => {
      await openSample(page, side);
      await page.getByRole("button", { name: "Toggle the left panel" }).click();
      await expect(leftPanel(page)).toHaveCount(0);
      const panelsBefore = await openPanels(page);

      await presentButton(page).click();
      await expect(presentationBar(page)).toBeVisible();
      await expectEditorHidden(page);

      await presentationBar(page).getByRole("button", { name: "Stop presenting" }).click();
      await expectEditorShown(page, panelsBefore);
    });

    test("CV-20.9 the bar's full screen toggle enters and leaves full screen; stopping leaves it", async ({
      page,
    }) => {
      await openSample(page, side);
      const panelsBefore = await openPanels(page);
      await presentButton(page).click();
      const bar = presentationBar(page);
      const isFullScreen = () => page.evaluate(() => document.fullscreenElement !== null);

      await bar.getByRole("button", { name: "Full screen", exact: true }).click();
      await expect.poll(isFullScreen).toBe(true);
      await expect(bar.getByRole("button", { name: "Exit full screen" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await bar.getByRole("button", { name: "Exit full screen" }).click();
      await expect.poll(isFullScreen).toBe(false);

      await bar.getByRole("button", { name: "Full screen", exact: true }).click();
      await expect.poll(isFullScreen).toBe(true);
      await bar.getByRole("button", { name: "Stop presenting" }).click();
      await expect.poll(isFullScreen).toBe(false);
      await expectEditorShown(page, panelsBefore);
    });
  });
}
