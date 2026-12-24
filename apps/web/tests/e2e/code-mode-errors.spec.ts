// Mistakes in the code (CM-05) and what the canvas does until they are mended (CM-04.7), with the
// same steps on the design preview and the real editor.
import { expect, test, type Page } from "@playwright/test";

import {
  boxOf,
  card,
  clickHeader,
  header,
  openSample,
  sides,
  tableCount,
} from "./canvas-behavior-pages";
import {
  codeErrorCount,
  codeProblems,
  codeRegion,
  codeText,
  putCursorBehind,
  schemaPauseNotice,
  showView,
  textAroundCursor,
  wholeCode,
} from "./code-mode-pages";
import { openBlogFromTheList, saveInBrowser, withoutFileSystemAccess } from "./diagram-files";

test.use({ viewport: { width: 2300, height: 1000 } });

const sentence = "Table categories has no closing }.";
const pauseSentence = "Fix the errors in the code to edit the schema on the canvas.";

/** Deletes the `}` of categories, and leaves the cursor where it was. */
async function deleteClosingBrace(page: Page): Promise<void> {
  const text = await wholeCode(page);
  const start = text.indexOf("Table categories ");
  const end = text.indexOf("\n}", start) + "\n}".length;
  await putCursorBehind(page, text.slice(start, end));
  await page.keyboard.press("Backspace");
}

for (const side of sides) {
  test.describe(`mistakes in the code on the ${side} page`, () => {
    test(`CM-05.4 an error is underlined, marked in the gutter, told on hover, listed and counted (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await expect(codeProblems(page)).toHaveCount(0);
      await expect(codeErrorCount(page)).toHaveCount(0);
      await deleteClosingBrace(page);

      await expect(codeErrorCount(page)).toHaveText("1 error");
      await expect(page.getByTestId("code-errors-said")).toHaveText("1 error in the code");
      const line = (await wholeCode(page)).split("Table categories ")[0]!.split("\n").length;
      const row = codeProblems(page).getByRole("button");
      await expect(row).toHaveCount(1);
      await expect(row.locator("[data-code-problem-text]")).toHaveText(`${line}:1 ${sentence}`);

      // The click scrolls to it, so the marks are on the page.
      await row.click();
      await expect(codeText(page)).toBeFocused();
      const [before, after] = await textAroundCursor(page);
      expect(before).toBe("");
      expect(after).toMatch(/^Table categories /);
      const underline = codeRegion(page).locator(".code-problem-error").first();
      await expect(underline).toBeVisible();
      await expect(codeRegion(page).locator("[data-code-gutter-mark=error]:visible")).toHaveCount(
        1,
      );
      await underline.hover();
      await expect(page.locator(".code-problem-tooltip")).toHaveText(`Error: ${sentence}`);
    });

    test(`CM-05.5 the diagram keeps its last good state, and the brace typed back applies everything typed meanwhile (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      const countsBefore = await tableCount(page).innerText();
      await deleteClosingBrace(page);
      await expect(codeErrorCount(page)).toBeVisible();
      await page.keyboard.insertText("  parent_id int\n");
      // Longer than the pause: it was read, and the canvas stays.
      await page.waitForTimeout(700);
      expect(await tableCount(page).innerText()).toBe(countsBefore);
      await expect(card(page, "categories")).not.toContainText("parent_id");
      await page.keyboard.insertText("}");
      await expect(codeErrorCount(page)).toHaveCount(0);
      await expect(codeProblems(page)).toHaveCount(0);
      await expect(page.getByTestId("code-errors-said")).toHaveText("No errors in the code");
      await expect(tableCount(page)).toContainText("17 tables");
      await expect(card(page, "categories")).toContainText("parent_id");
    });

    test(`CM-04.7 while the code has errors the schema waits, and tables still move, resize and are selected (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await expect(schemaPauseNotice(page)).toHaveCount(0);
      await deleteClosingBrace(page);
      await expect(schemaPauseNotice(page)).toHaveText(pauseSentence);
      const addTable = page
        .locator("[data-editor-region=canvas]")
        .getByRole("button", { name: "Add table", exact: true });
      await expect(addTable).toBeDisabled();

      await clickHeader(page, "users");
      await page.getByRole("tab", { name: "Inspector" }).click();
      const inspector = page.getByRole("tabpanel", { name: "Inspector" });
      await expect(inspector.getByRole("textbox", { name: "Name" })).toHaveValue("users");
      await expect(inspector.getByRole("textbox", { name: "Name" })).toBeDisabled();
      await expect(inspector.getByRole("checkbox", { name: "Locked in place" })).toBeEnabled();

      const before = await boxOf(card(page, "users"));
      const grip = await boxOf(header(page, "users"));
      await page.mouse.move(grip.x + 40, grip.y + 12);
      await page.mouse.down();
      await page.mouse.move(grip.x + 40, grip.y + 72, { steps: 8 });
      await page.mouse.up();
      await expect.poll(async () => (await boxOf(card(page, "users"))).y).not.toBe(before.y);
      await page.keyboard.press("Alt+ArrowRight");
      await expect
        .poll(async () => (await boxOf(card(page, "users"))).width)
        .toBeGreaterThan(before.width);

      await page.keyboard.press("Delete");
      await expect(page.getByText(pauseSentence).first()).toBeVisible();
      await expect(tableCount(page)).toContainText("17 tables");

      // The errors stay in the way while the code is hidden.
      await showView(page, "Canvas");
      await expect(schemaPauseNotice(page)).toHaveText(pauseSentence);
      await showView(page, "Split");
      await putCursorBehind(page, await textBeforeTheMissingBrace(page));
      await page.keyboard.insertText("}");
      await expect(schemaPauseNotice(page)).toHaveCount(0);
      await expect(addTable).toBeEnabled();
    });

    test(`CM-05.6 what the diagram does not show yet stays in the text with a notice (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await putCursorBehind(page, "");
      const partial = "TablePartial base {\n  id int [pk]\n}\n\n";
      await page.keyboard.insertText(partial);
      const row = codeProblems(page).locator("[data-code-problem=notice]");
      await expect(row).toHaveCount(1);
      await expect(row).toContainText("1:1 Not shown on the diagram yet");
      await expect(codeProblems(page).locator("[data-code-problem=error]")).toHaveCount(0);
      await expect(codeErrorCount(page)).toHaveCount(0);
      await expect(schemaPauseNotice(page)).toHaveCount(0);
      await expect(codeRegion(page).locator(".code-problem-notice").first()).toBeVisible();
      await expect(tableCount(page)).toContainText("17 tables");
      expect((await wholeCode(page)).startsWith(partial)).toBe(true);
    });
  });
}

/** The text of categories up to where its `}` was. */
async function textBeforeTheMissingBrace(page: Page): Promise<string> {
  const text = await wholeCode(page);
  const start = text.indexOf("Table categories ");
  const nextBlock = text.indexOf("\nTable ", start + 1);
  return text.slice(start, nextBlock).trimEnd() + "\n";
}

test("CM-05.5 code saved with an error is there after a reload, with its error and the last good diagram", async ({
  page,
}) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  const countsBefore = await tableCount(page).innerText();
  await showView(page, "Split");
  await putCursorBehind(page, null);
  await page.keyboard.insertText("\nTable drafts {\n  id int\n");
  const typed = await wholeCode(page);
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("saved-state")).toContainText("saved now");
  await page.reload();
  await showView(page, "Split");
  await expect(codeErrorCount(page)).toHaveText("1 error");
  expect(await wholeCode(page)).toBe(typed);
  expect(await tableCount(page).innerText()).toBe(countsBefore);
});
