// An enum column's values in the Tables list, the same steps on the design preview and on the
// real editor (CV-19), on the blog (MySQL), where the values belong to the column (CO-09.3).
import { expect, test, type Locator, type Page } from "@playwright/test";

import { card, openSample, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const canvasRow = (page: Page, tableId: string, columnId: string) =>
  card(page, tableId).locator(`[data-column-row="${columnId}"]`);

const chipsOf = (page: Page, columnName: string) =>
  page.getByRole("list", { name: `Values of ${columnName}` }).locator("[data-enum-chip]");

/** Pastes text into a field as the clipboard would. */
async function pasteInto(field: Locator, text: string) {
  await field.evaluate((element, pastedText) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", pastedText);
    element.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
    );
  }, text);
}

/** Undoes the last change with the keyboard, from outside any field or chip. */
async function undo(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ControlOrMeta+z");
}

for (const side of sides) {
  test.describe(`enum values on the ${side} page`, () => {
    test(`CO-09.3 picking enum opens the values row: Enter, a comma and a paste add values, a repeated one is refused, each change one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      await canvasRow(page, "users", "users.display_name").dblclick();
      await expect(page.locator('[data-enum-values="users.display_name"]')).toHaveCount(0);
      const typeField = page.locator('[data-column-type="users.display_name"]');
      await typeField.fill("enum");
      await typeField.press("Enter");

      // The values come next after the type.
      const valueField = page.getByRole("textbox", { name: "Add a value to display_name" });
      await expect(valueField).toBeFocused();
      await expect(chipsOf(page, "display_name")).toHaveCount(0);
      await valueField.fill("draft");
      await valueField.press("Enter");
      await expect(chipsOf(page, "display_name")).toHaveText(["draft"]);
      await valueField.fill("review");
      await valueField.press(",");
      await expect(chipsOf(page, "display_name")).toHaveText(["draft", "review"]);
      await expect(valueField).toHaveValue("");
      await pasteInto(valueField, "live, gone");
      await expect(chipsOf(page, "display_name")).toHaveText(["draft", "review", "live", "gone"]);

      // A value already in the list is refused with a message.
      await valueField.fill("draft");
      await valueField.press("Enter");
      await expect(page.getByText("draft is already in the list.")).toBeVisible();
      await expect(chipsOf(page, "display_name")).toHaveText(["draft", "review", "live", "gone"]);

      // The paste was one change, so one undo takes both of its values away.
      await valueField.press("Escape");
      await undo(page);
      await expect(chipsOf(page, "display_name")).toHaveText(["draft", "review"]);
      await undo(page);
      await expect(chipsOf(page, "display_name")).toHaveText(["draft"]);
    });

    test(`CO-09.3 x removes a value, Backspace in the empty field the last, and Alt+Left/Right or dragging reorders, each one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      await canvasRow(page, "users", "users.role").dblclick();
      const chips = chipsOf(page, "role");
      await expect(chips).toHaveText(["reader", "author", "editor", "admin"]);

      // Alt+Right moves a value and keeps it in focus; Alt+Left moves it back.
      await chips.first().focus();
      await page.keyboard.press("Alt+ArrowRight");
      await expect(chips).toHaveText(["author", "reader", "editor", "admin"]);
      await expect(chips.nth(1)).toBeFocused();
      await page.keyboard.press("Alt+ArrowLeft");
      await expect(chips).toHaveText(["reader", "author", "editor", "admin"]);

      await page
        .getByRole("list", { name: "Values of role" })
        .getByRole("button", { name: "Remove value editor" })
        .click();
      await expect(chips).toHaveText(["reader", "author", "admin"]);
      const valueField = page.getByRole("textbox", { name: "Add a value to role" });
      await valueField.focus();
      await valueField.press("Backspace");
      await expect(chips).toHaveText(["reader", "author"]);

      // Dragging a chip onto another drops it there.
      const from = (await chips.nth(1).boundingBox())!;
      const to = (await chips.nth(0).boundingBox())!;
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 });
      await page.mouse.up();
      await expect(chips).toHaveText(["author", "reader"]);

      await undo(page);
      await expect(chips).toHaveText(["reader", "author"]);
      await undo(page);
      await expect(chips).toHaveText(["reader", "author", "admin"]);
      await undo(page);
      await expect(chips).toHaveText(["reader", "author", "editor", "admin"]);
    });
  });
}
