// The code editor and the view switch match the design preview pixel for pixel (CV-19.4), light and
// dark: the editor with its text, with a folded block and with find and replace open.
import { expect, test } from "@playwright/test";

import {
  codeErrorCount,
  codeRegion,
  putCursorBehind,
  schemaPauseNotice,
  showView,
} from "./code-mode-pages";
import {
  comparisonLevels,
  compareElements,
  expectNoDifferences,
  openBoth,
  parityPageOptions,
  themes,
  type Comparison,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

for (const theme of themes) {
  test(`CM-01.1 CM-02.1 and CV-19.4 the code editor matches the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const pages = [preview.page, real.page];
    const comparisons: Comparison[] = [];
    const compare = async (label: string, selector: string) => {
      for (const page of pages) {
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await page.mouse.move(0, 0);
        await page.waitForTimeout(300);
      }
      comparisons.push(await compareElements(testInfo, preview, real, label, selector, selector));
    };
    const editor = "[data-editor-region=code]";

    for (const page of pages) {
      await showView(page, "Split");
    }
    await compare("view switch", '[role=group][aria-label="Editor view"]');
    await compare("code editor in Split", editor);
    await compare("canvas controls in Split", '[role=toolbar][aria-label="Canvas controls"]');
    for (const page of pages) {
      await putCursorBehind(page, "");
      await page.keyboard.insertText("TablePartial base {\n}\nTable drafts [\n");
      await expect(codeErrorCount(page)).toBeVisible();
      await expect(schemaPauseNotice(page)).toBeVisible();
    }
    await compare("code editor with errors", editor);
    await compare("notice on the canvas", "[data-testid=schema-pause-notice]");
    for (const page of pages) {
      await putCursorBehind(page, "Table drafts [\n");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(codeErrorCount(page)).toHaveCount(0);
      await showView(page, "Code");
      await codeRegion(page).getByTitle("Fold line", { exact: true }).first().click();
      await expect(codeRegion(page).locator(".cm-foldPlaceholder")).toHaveCount(1);
    }
    await compare("code editor with a folded block", editor);
    expectNoDifferences(comparisons);
    await close();
  });
}
