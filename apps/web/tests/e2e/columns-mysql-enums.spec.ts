// A MySQL enum column on the canvas, the same steps on the design preview and on the real editor
// (CV-19), on the blog sample (CO-09.4); and two rules both pages share around it: a type change
// clears the attributes the new type cannot have (CO-08.1), and fitting a table's width counts
// `unsigned` after a number type (TB-11.4).
import { expect, test, type Locator, type Page } from "@playwright/test";

import { card, clickHeader, openSample, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const canvasRow = (page: Page, tableId: string, columnId: string) =>
  card(page, tableId).locator(`[data-column-row="${columnId}"]`);

/** Whether the element shows all its text, not cut with an ellipsis. */
async function showsWholeText(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => element.scrollWidth <= element.clientWidth);
}

/** Types a column's type in the Tables list and leaves the field, which keeps the text. */
async function typeColumnType(page: Page, columnId: string, typeText: string) {
  const typeField = page.locator(`[data-column-type="${columnId}"]`);
  await typeField.fill(typeText);
  await typeField.press("Tab");
}

for (const side of sides) {
  test.describe(`MySQL enums on the ${side} page`, () => {
    test(`CO-09.4 on MySQL the canvas shows enum('a','b') with the column's values, cut short at half the row, every value in its tooltip (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      const roleRow = canvasRow(page, "users", "users.role");
      const roleType = roleRow.getByTestId("column-type");
      await expect(roleType).toHaveText("enum('reader','author','editor','admin')");
      await expect(roleType).toHaveAttribute("title", "enum: reader, author, editor, admin");

      // A long value makes the type longer than half the row: it is cut, the tooltip keeps it.
      await roleRow.dblclick();
      const valueField = page.getByRole("textbox", { name: "Add a value to role" });
      await valueField.fill("community_moderator");
      await valueField.press("Enter");
      await expect(roleType).toHaveText(
        "enum('reader','author','editor','admin','community_moderator')",
      );
      await expect(roleType).toHaveAttribute(
        "title",
        "enum: reader, author, editor, admin, community_moderator",
      );
      const rowWidth = (await roleRow.boundingBox())!.width;
      const typeWidth = (await roleType.boundingBox())!.width;
      expect(typeWidth).toBeLessThanOrEqual(rowWidth / 2 + 1);
      expect(await showsWholeText(roleType.locator(".truncate"))).toBe(false);
      // The column name keeps its room.
      expect(await showsWholeText(roleRow.getByText("role", { exact: true }))).toBe(true);

      // A set column writes its values the same way.
      await expect(canvasRow(page, "posts", "posts.flags").getByTestId("column-type")).toHaveText(
        "set('featured','pinned','sponsored')?",
      );
    });

    test(`CO-08.1 changing a column's type to one without auto increment or unsigned clears both, and undo brings them back (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      const idRow = canvasRow(page, "users", "users.id");
      await expect(idRow.locator("[data-auto-increment]")).toHaveCount(1);
      await expect(idRow.getByTestId("column-type")).toHaveText(/^int\s+unsigned$/);

      await idRow.dblclick();
      await typeColumnType(page, "users.id", "text");
      await expect(idRow.getByTestId("column-type")).toHaveText("text");
      await expect(idRow.locator("[data-auto-increment]")).toHaveCount(0);

      // Back to int, the attributes stay cleared: the type change dropped them.
      await typeColumnType(page, "users.id", "int");
      await expect(idRow.getByTestId("column-type")).toHaveText("int");
      await expect(idRow.locator("[data-auto-increment]")).toHaveCount(0);

      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.keyboard.press("ControlOrMeta+z");
      await expect(idRow.getByTestId("column-type")).toHaveText("text");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(idRow.getByTestId("column-type")).toHaveText(/^int\s+unsigned$/);
      await expect(idRow.locator("[data-auto-increment]")).toHaveCount(1);
    });

    test(`TB-11.4 double-clicking a corner fits a MySQL table's width to its rows, unsigned counted (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      // A bigint user_id is author_profiles' widest row only with `unsigned` counted.
      const userIdRow = canvasRow(page, "author_profiles", "author_profiles.user_id");
      await userIdRow.dblclick();
      await typeColumnType(page, "author_profiles.user_id", "bigint");
      await expect(userIdRow.getByTestId("column-type")).toHaveText(/^bigint\s+unsigned$/);

      await clickHeader(page, "author_profiles");
      const widthBefore = (await card(page, "author_profiles").boundingBox())!.width;
      await card(page, "author_profiles")
        .locator('[data-table-resize-corner="right"]')
        .last()
        .dblclick();
      await expect
        .poll(async () => (await card(page, "author_profiles").boundingBox())!.width)
        .not.toBe(widthBefore);
      // The name and the type sit side by side, neither cut.
      expect(await showsWholeText(userIdRow.getByText("user_id", { exact: true }))).toBe(true);
      expect(await showsWholeText(userIdRow.getByTestId("column-type"))).toBe(true);
    });
  });
}
