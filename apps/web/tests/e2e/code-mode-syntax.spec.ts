// Where the code has its relationships (CM-13) and the comment with the syntax on top of it (CM-14),
// with the same steps on the design preview and the real editor.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { staticBuildDiagrams } from "./browser-diagrams";
import {
  boxOf,
  emptyCanvasPoint,
  openSample,
  sides,
  tableCount,
  waitUntilStill,
} from "./canvas-behavior-pages";
import { tableNode } from "./canvas-diagrams";
import {
  codeErrorCount,
  codeRegion,
  codeText,
  pasteCode,
  putCursorBehind,
  showView,
  wholeCode,
} from "./code-mode-pages";
import { createEmptyDiagram, saveInBrowser, withoutFileSystemAccess } from "./diagram-files";
import { applyWithEnter, openDiagramSettings, pressHistoryKey } from "./diagram-settings-steps";
import { libraryCode, libraryCodeInColumns } from "./relationship-places";

test.use({ viewport: { width: 1600, height: 900 } });

type PlaceName = "Separate" | "In the column";

const pauseSentence = "Fix the errors in the code to edit the schema on the canvas.";
const examples: Record<PlaceName, string> = {
  Separate: "Ref: posts.user_id > users.id",
  "In the column": "user_id bigint [ref: > users.id]",
};

const places = (dialog: Locator) => dialog.getByRole("group", { name: "Relationships in code" });
const placeChoice = (dialog: Locator, placeName: PlaceName) =>
  places(dialog).getByRole("radio", { name: placeName, exact: true });

async function closeSettings(page: Page, dialog: Locator): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
}

async function choosePlace(page: Page, placeName: PlaceName): Promise<void> {
  const dialog = await openDiagramSettings(page);
  await placeChoice(dialog, placeName).check();
  await applyWithEnter(dialog);
}

async function expectChosenPlace(page: Page, placeName: PlaceName): Promise<void> {
  const dialog = await openDiagramSettings(page);
  await expect(placeChoice(dialog, placeName)).toBeChecked();
  await closeSettings(page, dialog);
}

/** Writes the library in the place of the whole code. */
async function writeLibrary(page: Page): Promise<void> {
  await putCursorBehind(page, null);
  await page.keyboard.press("ControlOrMeta+a");
  await pasteCode(page, libraryCode);
  await expect(tableCount(page)).toContainText(/(^|\D)2 tables/);
  await expect(tableCount(page)).toContainText("4 relationships");
  await expect(codeErrorCount(page)).toHaveCount(0);
  expect(await wholeCode(page)).toBe(libraryCode);
}

/** Leaves the editor and shows both tables of the library, so the canvas draws every line. */
async function showLibraryOnCanvas(page: Page): Promise<void> {
  const { x, y } = await emptyCanvasPoint(page);
  await page.mouse.click(x, y);
  await expect(codeText(page)).not.toBeFocused();
  await page.keyboard.press("Shift+Digit1");
  await waitUntilStill(tableNode(page, "books"));
}

/** The ids of the lines on the canvas. */
const lineIds = (page: Page): Promise<string[]> =>
  page
    .locator("[data-relationship-hit], [data-relationship-hit-area]")
    .evaluateAll((lines) =>
      lines
        .map(
          (line) =>
            line.getAttribute("data-relationship-hit") ??
            line.getAttribute("data-relationship-hit-area")!,
        )
        .sort(),
    );

/** The lines of the comment on top of the code, up to the blank line under it. */
async function commentLines(page: Page): Promise<string[]> {
  const lines = (await wholeCode(page)).split("\n");
  const count = lines.findIndex((line) => !line.startsWith("//"));
  expect(lines[count]).toBe("");
  return lines.slice(0, count);
}

function expectWholeSyntax(comment: string[]): void {
  expect(comment.length).toBeGreaterThan(0);
  expect(comment.length).toBeLessThanOrEqual(30);
  const text = comment.join("\n");
  for (const shown of [
    /^\/\/ Table \w+ \{/m,
    /\[pk, increment\]/,
    /not null, unique/,
    /default: /,
    /^\/\/ Enum \w+ \{/m,
    /indexes \{/,
    /Note: '/,
    /^\/\/ TableGroup \w+ \{/m,
    /\[ref: > \w+\.\w+\]/,
    /^\/\/ Ref: \w+\.\w+ > \w+\.\w+/m,
  ]) {
    expect(text).toMatch(shown);
  }
}

for (const side of sides) {
  test.describe(`the syntax and the relationships of the code on the ${side} page`, () => {
    test(`CM-13.1 Diagram settings has Relationships in code with an example for each choice (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      const dialog = await openDiagramSettings(page);
      await expect(places(dialog).getByRole("radio")).toHaveCount(2);
      await expect(placeChoice(dialog, "Separate")).toBeChecked();
      for (const placeName of ["Separate", "In the column"] as const) {
        await expect(placeChoice(dialog, placeName)).toBeEnabled();
        await expect(placeChoice(dialog, placeName)).toHaveAccessibleDescription(
          examples[placeName],
        );
        await expect(places(dialog).getByText(examples[placeName], { exact: true })).toBeVisible();
      }
      // What stays a `Ref` in both (CM-13.3).
      await expect(places(dialog)).toHaveAccessibleDescription(
        /a name, a color, a note, an action, more than one column .* stays a Ref line/,
      );

      // An example chooses too, as the rest of its label.
      await places(dialog).getByText(examples["In the column"], { exact: true }).click();
      await expect(placeChoice(dialog, "In the column")).toBeChecked();
      await applyWithEnter(dialog);
      await expectChosenPlace(page, "In the column");
      await pressHistoryKey(page, "ControlOrMeta+z");
      await expectChosenPlace(page, "Separate");
    });

    test(`CM-13.4 applying the other choice moves what fits in one undo step, and leaves every other line (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await writeLibrary(page);
      await showLibraryOnCanvas(page);
      const idsBefore = await lineIds(page);
      expect(idsBefore.length).toBeGreaterThan(0);

      await choosePlace(page, "In the column");
      await expect.poll(() => wholeCode(page)).toBe(libraryCodeInColumns);
      await expect(tableCount(page)).toContainText("4 relationships");
      expect(await lineIds(page)).toEqual(idsBefore);

      await pressHistoryKey(page, "ControlOrMeta+z");
      await expect.poll(() => wholeCode(page)).toBe(libraryCode);
      await expectChosenPlace(page, "Separate");
      expect(await lineIds(page)).toEqual(idsBefore);
      await pressHistoryKey(page, "ControlOrMeta+Shift+z");
      await expect.poll(() => wholeCode(page)).toBe(libraryCodeInColumns);

      // Back again: each that moved is a `Ref` of its own.
      await choosePlace(page, "Separate");
      await expect.poll(() => wholeCode(page)).not.toContain("ref: ");
      expect(await wholeCode(page)).toMatch(/^Ref: authors\.mentor_id > authors\.id$/m);
      expect(await wholeCode(page)).toMatch(/^Ref: books\.author_id > authors\.id$/m);
      expect(await lineIds(page)).toEqual(idsBefore);
    });

    test(`CM-13.4 with errors in the code the choice is disabled and says why (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await writeLibrary(page);
      await putCursorBehind(page, "Table books {");
      await page.keyboard.press("Backspace");
      await expect(codeErrorCount(page)).toBeVisible();

      const dialog = await openDiagramSettings(page);
      await expect(placeChoice(dialog, "Separate")).toBeDisabled();
      await expect(placeChoice(dialog, "In the column")).toBeDisabled();
      await expect(places(dialog).getByText(pauseSentence)).toBeVisible();
      await expect(places(dialog)).toHaveAccessibleDescription(new RegExp(pauseSentence));
      // The other settings can still change.
      await dialog.getByRole("switch", { name: "Table comments collapsed" }).check();
      await applyWithEnter(dialog);

      await putCursorBehind(page, "Table books ");
      await page.keyboard.insertText("{");
      await expect(codeErrorCount(page)).toHaveCount(0);
      const mendedDialog = await openDiagramSettings(page);
      await expect(places(mendedDialog).getByText(pauseSentence)).toHaveCount(0);
      await expect(placeChoice(mendedDialog, "In the column")).toBeEnabled();
      await closeSettings(page, mendedDialog);
    });

    test(`CM-13.1 the choice passes axe and fits 360 px, in both themes (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        for (const width of [1600, 360]) {
          await page.setViewportSize({ width, height: 900 });
          const dialog = await openDiagramSettings(page);
          await places(dialog).scrollIntoViewIfNeeded();
          const { violations } = await new AxeBuilder({ page }).include("[role=dialog]").analyze();
          expect(violations, `${colorScheme}, ${width} px`).toEqual([]);
          const dialogBox = await boxOf(dialog);
          for (const example of Object.values(examples)) {
            const exampleBox = await boxOf(places(dialog).getByText(example, { exact: true }));
            expect(exampleBox.x).toBeGreaterThanOrEqual(dialogBox.x);
            expect(exampleBox.x + exampleBox.width).toBeLessThanOrEqual(
              dialogBox.x + dialogBox.width,
            );
          }
          expect(
            await dialog.evaluate((element) => element.scrollWidth - element.clientWidth),
          ).toBeLessThanOrEqual(0);
          await closeSettings(page, dialog);
        }
      }
    });

    test(`CM-14.1 the code of a drawn diagram starts with the syntax by example (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      expectWholeSyntax(await commentLines(page));
      expect(await wholeCode(page)).toMatch(/^Table orders /m);
      await expect(codeErrorCount(page)).toHaveCount(0);
    });

    test(`CM-14.3 the syntax folds from the gutter, and once deleted it stays away (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      const comment = await commentLines(page);
      await expect(codeText(page)).toContainText("Table lessons");
      await codeRegion(page).getByTitle("Fold line", { exact: true }).first().click();
      await expect(codeRegion(page).locator(".cm-foldPlaceholder")).toHaveCount(1);
      await expect(codeText(page)).toContainText(comment[0]!);
      await expect(codeText(page)).not.toContainText("Table lessons");
      await codeRegion(page).locator(".cm-foldPlaceholder").click();
      await expect(codeText(page)).toContainText("Table lessons");

      const written = (await wholeCode(page)).slice(comment.join("\n").length + 2);
      await putCursorBehind(page, null);
      await page.keyboard.press("ControlOrMeta+a");
      await pasteCode(page, written);
      expect(await wholeCode(page)).toBe(written);
      await showView(page, "Canvas");
      await showView(page, "Split");
      expect(await wholeCode(page)).toBe(written);
    });
  });
}

test("CM-13.1 CM-14.1 a new diagram's code has only the syntax, and the choice is saved with the diagram", async ({
  page,
}) => {
  await withoutFileSystemAccess(page);
  await createEmptyDiagram(page, {
    listAddress: staticBuildDiagrams.listAddress,
    diagramName: "Library",
  });
  await showView(page, "Split");
  const comment = await commentLines(page);
  expectWholeSyntax(comment);
  expect(await wholeCode(page)).toBe(`${comment.join("\n")}\n\n`);

  await writeLibrary(page);
  await choosePlace(page, "In the column");
  await expect.poll(() => wholeCode(page)).toBe(libraryCodeInColumns);
  await saveInBrowser(page);
  await page.reload();
  await showView(page, "Split");
  await expect.poll(() => wholeCode(page)).toBe(libraryCodeInColumns);
  await expectChosenPlace(page, "In the column");
});
