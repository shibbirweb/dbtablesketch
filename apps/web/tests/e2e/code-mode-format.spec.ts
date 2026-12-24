// Format in the code editor (CM-08.2), with the same steps on the design preview and the real editor:
// the keys, the button and the command palette do the same, as one undo step of the editor.
import { expect, test, type Page } from "@playwright/test";

import { emptyCanvasPoint, openSample, sides, tableCount } from "./canvas-behavior-pages";
import {
  codeErrorCount,
  codeRegion,
  codeText,
  pasteCode,
  putCursorBehind,
  showView,
  wholeCode,
} from "./code-mode-pages";

test.use({ viewport: { width: 2300, height: 1000 } });

const untidyTable = "Table gift_cards {\n        id    int   [pk] // kept\n}\n";
const tidyTable = /Table gift_cards \{\n {2}id int \[pk\] \/\/ kept\n\}/;

const formatButton = (page: Page) =>
  codeRegion(page).getByRole("button", { name: "Format code", exact: true });

async function openCommandPalette(page: Page) {
  const { x, y } = await emptyCanvasPoint(page);
  await page.mouse.click(x, y);
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette.getByRole("combobox").fill("Format code");
  return palette;
}

const waysToFormat: Record<string, (page: Page) => Promise<void>> = {
  "Shift+Alt+F": (page) => page.keyboard.press("Shift+Alt+F"),
  "the Format button": (page) => formatButton(page).click(),
  "the command palette": async (page) => {
    const palette = await openCommandPalette(page);
    await palette.getByRole("option", { name: /^Format code/ }).click();
  },
};

for (const side of sides) {
  for (const [way, format] of Object.entries(waysToFormat)) {
    test(`CM-08.2 ${way} formats the code as one undo step and leaves the diagram (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await putCursorBehind(page, null);
      await pasteCode(page, untidyTable);
      await expect(tableCount(page)).toContainText("18 tables");
      const untidyText = await wholeCode(page);
      const countsBefore = await tableCount(page).innerText();

      await format(page);
      await expect.poll(() => wholeCode(page)).toMatch(tidyTable);
      await expect(tableCount(page)).toHaveText(countsBefore, { useInnerText: true });

      await codeText(page).focus();
      await page.keyboard.press("ControlOrMeta+z");
      await expect.poll(() => wholeCode(page)).toBe(untidyText);
      await expect(tableCount(page)).toHaveText(countsBefore, { useInnerText: true });
    });
  }

  test(`CM-08.2 Format is disabled with its reason while the code has errors (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await showView(page, "Split");
    await expect(formatButton(page)).toBeEnabled();
    await putCursorBehind(page, null);
    await pasteCode(page, "Table gift_cards {\n      id int\n");
    await expect(codeErrorCount(page)).toHaveText("1 error");
    const textWithError = await wholeCode(page);

    await expect(formatButton(page)).toBeDisabled();
    await expect(formatButton(page)).toHaveAccessibleDescription(
      "Fix the errors to format the code.",
    );
    await codeText(page).focus();
    await page.keyboard.press("Shift+Alt+F");
    await expect(
      page.locator("[data-sonner-toast]").getByText("Fix the errors to format the code."),
    ).toBeVisible();
    expect(await wholeCode(page)).toBe(textWithError);
    const palette = await openCommandPalette(page);
    await expect(palette.getByRole("option", { name: /^Format code/ })).toHaveCount(0);
  });
}
