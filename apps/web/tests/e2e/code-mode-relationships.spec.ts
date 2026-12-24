// What the code says of a relationship on the canvas (CM-12), with the same steps on the design
// preview and the real editor: its line ends, its name and its color.
import { expect, test, type Page } from "@playwright/test";

import { emptyCanvasPoint, openSample, sides, tableCount } from "./canvas-behavior-pages";
import {
  codeErrorCount,
  codeText,
  pasteCode,
  putCursorBehind,
  showView,
  wholeCode,
} from "./code-mode-pages";
import {
  labelLines,
  lineColorChoice,
  lineLabel,
  lineStroke,
  openLineOptions,
  tokenColor,
  useLabelsNotation,
} from "./line-steps";
import { relationshipForms, relationshipFormsCode } from "./relationship-forms";

test.use({ viewport: { width: 2300, height: 1000 } });

const orderUser = "orders.user_id->users.id";

/** Takes the focus out of the editor and the selection off the canvas. */
async function leaveCode(page: Page): Promise<void> {
  const { x, y } = await emptyCanvasPoint(page);
  await page.mouse.click(x, y);
  await expect(codeText(page)).not.toBeFocused();
}

/** The line of the code that links orders to users. */
async function orderUserLine(page: Page): Promise<string> {
  const line = /^Ref\b.*\borders\.user_id\b.*$/m.exec(await wholeCode(page));
  expect(line).not.toBeNull();
  return line![0];
}

/**
 * How each named line is drawn at both sides: what is drawn at an end belongs to the column row it
 * is nearest to. Labels give their text, markers what they are.
 */
const drawnEnds = (page: Page): Promise<Record<string, [string, string]>> =>
  page.evaluate(() => {
    const canvas = document.querySelector("[data-editor-region=canvas]")!;
    const rowsOf = (tableName: string) => {
      const table = [...canvas.querySelectorAll("[data-table-node]")].find(
        (node) => node.querySelector("[data-testid=table-name]")?.textContent?.trim() === tableName,
      );
      return [...(table?.querySelectorAll("[data-column-row]") ?? [])];
    };
    const leftRows = rowsOf("left_side");
    const rightRows = rowsOf("right_side");
    const distance = (mark: Element, row: Element) => {
      const markBox = mark.getBoundingClientRect();
      const rowBox = row.getBoundingClientRect();
      const x = markBox.x + markBox.width / 2;
      const y = markBox.y + markBox.height / 2;
      return Math.hypot(
        Math.max(rowBox.left - x, 0, x - rowBox.right),
        Math.max(rowBox.top - y, 0, y - rowBox.bottom),
      );
    };
    const drawn: Record<string, [string, string]> = {};
    for (const label of canvas.querySelectorAll<HTMLElement>("[data-line-label]")) {
      const name = label.textContent!.trim();
      const relationshipId = CSS.escape(label.dataset.lineLabel!);
      const hitPath = canvas.querySelector(
        `[data-relationship-hit="${relationshipId}"], [data-relationship-hit-area="${relationshipId}"]`,
      );
      const line = hitPath?.closest("g:has([data-relationship-end])");
      const isOfColumn = (row: Element) =>
        row.querySelector("[data-column-name]")?.textContent?.trim() === name;
      const leftRow = leftRows.find(isOfColumn);
      const rightRow = rightRows.find(isOfColumn);
      if (!line || !leftRow || !rightRow) {
        continue;
      }
      const written: [string, string] = ["", ""];
      for (const mark of line.querySelectorAll<SVGElement>(
        "[data-relationship-end], [data-optional-mark]",
      )) {
        const side = distance(mark, leftRow) < distance(mark, rightRow) ? 0 : 1;
        const optional = mark.dataset.optionalMark === undefined ? "" : " optional";
        written[side] += optional || mark.dataset.marker || mark.textContent!.trim();
      }
      drawn[name] = written;
    }
    return drawn;
  });

/** The crow's foot markers that say the same as an end's label (RL-10.1, RL-10.2). */
const markersOf = (label: string) =>
  `${label.endsWith("*") ? "many" : "one"}${label.startsWith("0") ? " optional" : ""}`;

for (const side of sides) {
  test.describe(`relationships from the code on the ${side} page`, () => {
    test(`CM-12.1 every Ref operator draws the ends of its kind and optional sides (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await putCursorBehind(page, null);
      await page.keyboard.press("ControlOrMeta+a");
      await pasteCode(page, relationshipFormsCode);
      await expect(tableCount(page)).toContainText(/(^|\D)2 tables/);
      await expect(tableCount(page)).toContainText(`${relationshipForms.length} relationships`);
      await expect(codeErrorCount(page)).toHaveCount(0);
      await leaveCode(page);
      await page.keyboard.press("Shift+Digit1");
      await labelLines(page, "Constraint name");

      await expect
        .poll(() => drawnEnds(page))
        .toEqual(
          Object.fromEntries(
            relationshipForms.map(({ name, ends }) => [name, ends.map(markersOf)]),
          ),
        );
      await useLabelsNotation(page);
      await expect
        .poll(() => drawnEnds(page))
        .toEqual(Object.fromEntries(relationshipForms.map(({ name, ends }) => [name, ends])));
    });

    test(`CM-12.2 a Ref's name labels its line, and one without a name has the default (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await labelLines(page, "Constraint name");
      const label = lineLabel(page, orderUser);
      await expect(label).toHaveText("orders_user_id_fkey");

      const unnamed = await orderUserLine(page);
      expect(unnamed).toMatch(/^Ref:/);
      await putCursorBehind(page, unnamed);
      await page.keyboard.press("Home");
      for (let letter = 0; letter < "Ref".length; letter++) {
        await page.keyboard.press("ArrowRight");
      }
      await page.keyboard.insertText(" placed_by");
      await expect(label).toHaveText("placed_by");
      await page.keyboard.insertText("_user");
      await expect(label).toHaveText("placed_by_user");
      expect(await orderUserLine(page)).toBe(unnamed.replace("Ref:", "Ref placed_by_user:"));

      for (let letter = 0; letter < " placed_by_user".length; letter++) {
        await page.keyboard.press("Backspace");
      }
      await expect(label).toHaveText("orders_user_id_fkey");
      expect(await orderUserLine(page)).toBe(unnamed);
    });

    test(`CM-12.3 a Ref's color colors its line, and a color chosen on the canvas is written into it (${side})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
      await openSample(page, side);
      await showView(page, "Split");
      const uncolored = await orderUserLine(page);
      expect(uncolored).toMatch(/\]$/);
      const textBefore = await wholeCode(page);
      const coloredLine = (hex: string) => uncolored.replace(/\]$/, `, color: ${hex}]`);
      const typeColor = async (hex: string) => {
        await putCursorBehind(page, (await orderUserLine(page)).replace(/\]$/, ""));
        await page.keyboard.insertText(hex);
      };

      // A color of the palette is drawn in the theme's token, any other as it is.
      await typeColor(", color: #0d9488");
      const teal = await tokenColor(page, "--table-teal");
      await expect.poll(() => lineStroke(page, orderUser)).toBe(teal);
      for (let letter = 0; letter < "#0d9488".length; letter++) {
        await page.keyboard.press("Backspace");
      }
      await page.keyboard.insertText("#ff00aa");
      await expect.poll(() => lineStroke(page, orderUser)).toBe("rgb(255, 0, 170)");
      expect(await orderUserLine(page)).toBe(coloredLine("#ff00aa"));

      await leaveCode(page);
      await openLineOptions(page, orderUser);
      await lineColorChoice(page).getByTitle("Violet", { exact: true }).click();
      await expect.poll(() => orderUserLine(page)).toBe(coloredLine("#7c3aed"));
      const violet = await tokenColor(page, "--table-violet");
      await expect.poll(() => lineStroke(page, orderUser)).toBe(violet);
      expect(await wholeCode(page)).toBe(textBefore.replace(uncolored, coloredLine("#7c3aed")));

      await lineColorChoice(page).getByTitle("Default", { exact: true }).click();
      await expect.poll(() => wholeCode(page)).toBe(textBefore);
    });
  });
}
