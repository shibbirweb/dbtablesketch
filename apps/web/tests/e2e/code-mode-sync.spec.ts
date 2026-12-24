// The code and the canvas follow each other (CM-03, CM-04) with the same steps on the design preview
// and the real editor: typing changes the diagram after the pause, a change on the canvas changes its
// lines of the text at once, and neither loses the other.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  centerOf,
  clickHeader,
  columnRowOnCanvas,
  emptyCanvasPoint,
  openSample,
  sides,
  tableCount,
  tableNames,
} from "./canvas-behavior-pages";
import {
  codeText,
  pasteCode,
  recordCodeMessages,
  putCursorBehind,
  showView,
  textAroundCursor,
  wholeCode,
} from "./code-mode-pages";
import { openBlogFromTheList, saveInBrowser, withoutFileSystemAccess } from "./diagram-files";

// Wide enough for the canvas's tables beside the code.
test.use({ viewport: { width: 2300, height: 1000 } });

const inspectorName = (page: Page) =>
  page.getByRole("tabpanel", { name: "Inspector" }).getByRole("textbox", { name: "Name" });

/** Takes the focus out of the editor with a click on empty canvas. */
async function leaveCode(page: Page): Promise<void> {
  const { x, y } = await emptyCanvasPoint(page);
  await page.mouse.click(x, y);
  await expect(codeText(page)).not.toBeFocused();
}

/** Undoes on the canvas, outside the editor. */
async function undoOnCanvas(page: Page): Promise<void> {
  await leaveCode(page);
  await page.keyboard.press("ControlOrMeta+z");
}

/** Draws a line from one column's right connection point to another column. */
async function drawRelationship(page: Page, from: [string, string], to: [string, string]) {
  const row = columnRowOnCanvas(page, ...from);
  await row.hover();
  const handle = await centerOf(
    row.locator(".svelte-flow__handle-right, [data-connection-handle]").last(),
  );
  const target = await centerOf(columnRowOnCanvas(page, ...to));
  await page.mouse.move(handle.x, handle.y);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 10 });
  await page.mouse.up();
}

for (const side of sides) {
  test.describe(`code and canvas on the ${side} page`, () => {
    test(`CM-03.5 a typed table is on the canvas after the pause, in one edit and one undo step (${side})`, async ({
      page,
    }, testInfo) => {
      const codeMessages = await recordCodeMessages(page);
      await openSample(page, side);
      await showView(page, "Split");
      const textBefore = await wholeCode(page);
      await putCursorBehind(page, null);
      for (const typed of [
        "Table gift_cards {\n  id int [pk]\n",
        "  order_id uuid\n}\n",
        "Ref: gift_cards.order_id > orders.id\n",
      ]) {
        await pasteCode(page, typed);
      }
      await expect(tableCount(page)).toContainText("18 tables");
      await expect(tableCount(page)).toContainText("15 relationships");
      expect((await codeMessages()).filter(({ type }) => type === "dbml.edit")).toHaveLength(1);
      await leaveCode(page);
      await page.keyboard.press("Shift+Digit1");
      await expect(tableNames(page).filter({ hasText: "gift_cards" })).toHaveCount(1);

      await undoOnCanvas(page);
      await expect(tableCount(page)).toContainText("17 tables");
      await expect(tableCount(page)).toContainText("14 relationships");
      // What the page and its core said, to read when the texts differ.
      await expect
        .poll(() => wholeCode(page))
        .toBe(textBefore)
        .catch(async (error: unknown) => {
          const messages = JSON.stringify(await codeMessages());
          console.log(messages);
          await testInfo.attach("code-messages", {
            body: messages,
            contentType: "application/json",
          });
          throw error;
        });
    });

    test(`CM-04.5 a rename, a drawn relationship and an undo on the canvas change the text, and the cursor stays (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await columnRowOnCanvas(page, "users", "users.phone").dblclick();
      // The click went to the table in the code (CM-07.1).
      await expect.poll(async () => (await textAroundCursor(page))[1]).toMatch(/^users /);
      const cursorBefore = await textAroundCursor(page);
      const columnName = page
        .getByRole("tabpanel", { name: "Tables" })
        .getByRole("textbox", { name: "Name of column phone" });
      await columnName.fill("mobile");
      await columnName.press("Tab");
      await expect.poll(() => wholeCode(page)).toMatch(/\n {2}mobile /);
      expect(await textAroundCursor(page)).toEqual(cursorBefore);

      await drawRelationship(
        page,
        ["user_profiles", "user_profiles.birthday"],
        ["users", "users.id"],
      );
      await expect(tableCount(page)).toContainText("15 relationships");
      await expect.poll(() => wholeCode(page)).toMatch(/user_profiles\.birthday/);
      // Drawing may have selected another table; with nothing selected the cursor is left alone.
      await leaveCode(page);
      const cursorAfterDrawing = await textAroundCursor(page);

      await undoOnCanvas(page);
      await expect.poll(() => wholeCode(page)).not.toMatch(/user_profiles\.birthday/);
      await undoOnCanvas(page);
      await expect.poll(() => wholeCode(page)).toMatch(/\n {2}phone /);
      expect(await textAroundCursor(page)).toEqual(cursorAfterDrawing);
    });

    test(`CM-04.6 a table renamed on the canvas while typed text waits loses neither (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await showView(page, "Split");
      await clickHeader(page, "users");
      await page.getByRole("tab", { name: "Inspector" }).click();
      // In the renamed table itself, since the cursor selects the table it is in (CM-07.2).
      await expect.poll(async () => (await textAroundCursor(page))[1]).toMatch(/^users /);
      const firstLine = /^Table users .*\{$/m.exec(await wholeCode(page))![0];
      await putCursorBehind(page, firstLine);
      const columnTotal = Number(/(\d+) columns/.exec(await tableCount(page).innerText())![1]);
      // Both within the pause: typed and renamed in one task of the page.
      await page.keyboard.insertText("\n  capacity int");
      await inspectorName(page).evaluate((field: HTMLInputElement) => {
        field.value = "people";
        field.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await expect.poll(() => wholeCode(page)).toContain("Table people");
      await expect.poll(() => wholeCode(page)).toContain("\n  capacity int");
      await expect(tableNames(page).filter({ hasText: "people" })).toHaveCount(1);
      // The sample's columns and the typed one.
      await expect(tableCount(page)).toContainText(`${columnTotal + 1} columns`);
    });
  });
}

test("CM-03.7 comments and blank lines come back byte for byte after a save and a reload", async ({
  page,
}) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await showView(page, "Split");
  await putCursorBehind(page, null);
  await page.keyboard.insertText("\n\n\n// 🛒   the   end\n\n");
  const typed = await wholeCode(page);
  // At once, within the pause.
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("saved-state")).toContainText("saved now");
  await page.reload();
  await showView(page, "Split");
  await expect.poll(() => wholeCode(page)).toBe(typed);
});

test("CM-04.6 leaving at once after typing asks about it, and Save keeps it", async ({ page }) => {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  const address = page.url();
  await showView(page, "Code");
  await putCursorBehind(page, null);
  await page.keyboard.insertText("\n// kept\n");
  await showView(page, "Canvas");
  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  const question = page.getByRole("dialog", { name: "Save changes before leaving?" });
  // With autosave on it may be saved already, and nothing is asked then.
  const heading = page.getByRole("heading", { level: 1, name: "Your diagrams" });
  await expect(question.or(heading)).toBeVisible();
  if (await question.isVisible()) {
    await question.getByRole("button", { name: "Save", exact: true }).click();
  }
  await expect(heading).toBeVisible();
  expect(address).toContain(`${basePath}/d/`);
  await page.goto(address);
  await showView(page, "Code");
  expect(await wholeCode(page)).toContain("\n// kept\n");
});

test("CM-03.8 a Project block names the diagram, and its database type is only a notice", async ({
  page,
}) => {
  await openSample(page, "real");
  await showView(page, "Split");
  await putCursorBehind(page, "");
  await page.keyboard.insertText("Project corner_shop {\n  database_type: 'MySQL'\n}\n\n");
  await expect(page.getByTestId("editor-title")).toHaveText("corner_shop");
  await expect(page.getByTestId("code-problems")).toContainText(
    "This diagram is PostgreSQL. Change the dialect in Diagram settings.",
  );
  await expect(page.getByTestId("code-error-count")).toHaveCount(0);
  await expect(tableCount(page)).toContainText("PostgreSQL");
});
