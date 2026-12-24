// The keyboard in the code editor (CM-06.4, NV-09): its keys act on the text alone, the list of
// autocomplete takes its own (CM-06.2), and Escape leaves. The same steps on the design preview and
// the real editor.
import { expect, test } from "@playwright/test";

import { clickHeader, openSample, sides, tableCount } from "./canvas-behavior-pages";
import {
  codeRegion,
  codeText,
  putCursorBehind,
  selectedTableNode,
  showView,
  textAroundCursor,
  wholeCode,
} from "./code-mode-pages";

test.use({ viewport: { width: 1800, height: 900 } });

for (const side of sides) {
  test.describe(`keys in the code editor on the ${side} page`, () => {
    test(`CM-06.4 keys act on the text, and the canvas keeps its selection, tool and history (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await clickHeader(page, "users");
      await expect.poll(async () => (await textAroundCursor(page))[1]).toMatch(/^users /);
      const countsBefore = await tableCount(page).innerText();
      const textBefore = await wholeCode(page);
      const selectTool = page
        .getByRole("toolbar", { name: "Canvas controls" })
        .getByRole("button", { name: "Select" });
      const toolBefore = await selectTool.getAttribute("aria-pressed");
      const undo = page
        .getByRole("toolbar", { name: "Canvas controls" })
        .getByRole("button", { name: "Undo" });
      await expect(undo).toBeDisabled();

      // A comment in the selected table's block, so the diagram has nothing to change.
      const firstLine = /^Table users .*\{$/m.exec(textBefore)![0];
      await putCursorBehind(page, firstLine);
      await page.keyboard.type(" // thnvfm");
      await page.keyboard.press("Backspace");
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("Delete");
      await expect.poll(() => wholeCode(page)).toContain(`${firstLine} // thnv\n`);
      await expect(selectedTableNode(page)).toHaveCount(1);
      await expect(tableCount(page)).toHaveText(countsBefore, { useInnerText: true });
      await expect(undo).toBeDisabled();
      expect(await selectTool.getAttribute("aria-pressed")).toBe(toolBefore);

      for (let step = 0; step < 6 && (await wholeCode(page)) !== textBefore; step++) {
        await page.keyboard.press("ControlOrMeta+z");
      }
      expect(await wholeCode(page)).toBe(textBefore);
      await page.keyboard.press("ControlOrMeta+a");
      const selected = await page.evaluate(() => document.getSelection()?.toString().length ?? 0);
      expect(selected).toBeGreaterThan(100);
      await expect(page.getByRole("region", { name: "Selected tables" })).toHaveCount(0);
      await page.keyboard.press("ControlOrMeta+f");
      await expect(codeRegion(page).getByRole("textbox", { name: "Find" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(codeText(page)).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(codeRegion(page)).toBeFocused();
      await expect(tableCount(page)).toHaveText(countsBefore, { useInnerText: true });
    });

    test(`CM-06.2 the list completes with Enter, and Escape closes it before it leaves the editor (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await putCursorBehind(page, null);
      const list = page.getByRole("listbox", { name: "Completions" });
      await page.keyboard.type("\nTab");
      await expect(list.getByRole("option").first()).toContainText("Table");
      // CodeMirror takes no key in the first moment of the list.
      await page.waitForTimeout(200);
      await page.keyboard.press("Enter");
      await expect(list).toHaveCount(0);
      await page.keyboard.type("carts {");
      await page.keyboard.press("Enter");
      await page.keyboard.type("payload jso");
      await expect(list.getByRole("option", { name: /^jsonb/ })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(list).toHaveCount(0);
      await expect(codeText(page)).toBeFocused();
      await page.keyboard.type("nb");
      await expect(list).toHaveCount(0);
      await page.keyboard.press("Enter");
      await page.keyboard.type("}");
      await expect(tableCount(page)).toContainText("18 tables");
      expect(await wholeCode(page)).toMatch(/\nTable carts \{\n\s+payload jsonb\n\s*\}$/);
      await page.keyboard.press("Escape");
      await expect(codeRegion(page)).toBeFocused();
    });
  });
}
