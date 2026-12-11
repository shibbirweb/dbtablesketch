// The presentation bar (CV-20.1) and the open command palette (NV-03.1) match the design preview
// pixel for pixel: the bar with the laser pointer and with a blue thick pen, the palette with an
// empty search and with a column search, light and dark.
import { expect, test } from "@playwright/test";

import {
  comparisonLevels,
  compareElements,
  expectNoDifferences,
  openBoth,
  parityPageOptions,
  themes,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

const presentationBar = '[role="toolbar"][aria-label="Presentation tools"]';
const commandPalette = '[role="dialog"]';
const modifier = process.platform === "darwin" ? "Meta" : "Control";

for (const theme of themes) {
  test(`CV-20.1 and CV-19.4 the presentation bar matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    for (const side of [preview, real]) {
      await side.page.getByRole("button", { name: "Present", exact: true }).click();
      await expect(side.page.locator(presentationBar)).toBeVisible();
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    const comparisons = [
      await compareElements(
        testInfo,
        preview,
        real,
        "bar, laser pointer",
        presentationBar,
        presentationBar,
      ),
    ];
    for (const side of [preview, real]) {
      const bar = side.page.locator(presentationBar);
      await bar.getByRole("radio", { name: "Pen", exact: true }).click();
      await bar.getByRole("radio", { name: "Blue", exact: true }).click();
      await bar.getByRole("radio", { name: "Thick", exact: true }).click();
      await side.page.mouse.move(side.canvasBox.x + 4, side.canvasBox.y + 4);
      await side.page.waitForTimeout(300);
    }
    comparisons.push(
      await compareElements(
        testInfo,
        preview,
        real,
        "bar, blue thick pen",
        presentationBar,
        presentationBar,
      ),
    );
    expectNoDifferences(comparisons);
    await close();
  });

  test(`NV-03.1 the command palette matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    for (const side of [preview, real]) {
      await side.page.keyboard.press(`${modifier}+k`);
      await expect(side.page.locator(commandPalette)).toBeVisible();
      await side.page.waitForTimeout(300);
    }
    const comparisons = [
      await compareElements(
        testInfo,
        preview,
        real,
        "palette, empty search",
        commandPalette,
        commandPalette,
      ),
    ];
    for (const side of [preview, real]) {
      await side.page.keyboard.type("orders.");
      await expect(side.page.locator(commandPalette).getByRole("option").first()).toBeVisible();
      await side.page.waitForTimeout(300);
    }
    comparisons.push(
      await compareElements(
        testInfo,
        preview,
        real,
        "palette, column search",
        commandPalette,
        commandPalette,
      ),
    );
    expectNoDifferences(comparisons);
    await close();
  });
}
