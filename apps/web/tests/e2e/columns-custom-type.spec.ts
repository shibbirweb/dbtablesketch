// A type the dialect does not know is kept as a custom type and listed in the Issues panel
// (CO-03.3), worded the same on the design preview and on the real editor (CV-19): the blog's
// users.email typed citext on MySQL, and the online shop's users.name typed ltree(3) on PostgreSQL,
// params and all. Undo takes the type back and the entry with it.
import { expect, test, type Page } from "@playwright/test";

import { card, openSample, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const issuesPanel = (page: Page) => page.getByRole("complementary", { name: "Issues" });

/** The Issues panel's entries that mention one column. */
const columnIssues = (page: Page, columnText: string) =>
  issuesPanel(page).locator("li", { hasText: `${columnText} ` });

/** Opens the Issues panel when it is closed. */
async function openIssuesPanel(page: Page) {
  const issuesToggle = page.getByRole("button", { name: "Toggle the issues panel" });
  if ((await issuesToggle.getAttribute("aria-pressed")) !== "true") {
    await issuesToggle.click();
  }
  await expect(issuesPanel(page)).toBeVisible();
}

/** Types a column's type in the Tables list and leaves the field, which keeps the text. */
async function typeColumnType(page: Page, tableId: string, columnId: string, typeText: string) {
  await card(page, tableId).locator(`[data-column-row="${columnId}"]`).dblclick();
  const typeField = page.locator(`[data-column-type="${columnId}"]`);
  await expect(typeField).toBeVisible();
  await typeField.fill(typeText);
  await typeField.press("Tab");
  await expect(
    card(page, tableId).locator(`[data-column-row="${columnId}"]`).getByTestId("column-type"),
  ).toHaveText(typeText);
}

/** Undoes the last change with the keyboard, from outside any field. */
async function undo(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ControlOrMeta+z");
}

for (const side of sides) {
  test.describe(`The custom type issue on the ${side} page`, () => {
    test(`CO-03.3 a type MySQL does not know is kept and listed in Issues as the design preview words it, until undone (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      await openIssuesPanel(page);
      const emailIssues = columnIssues(page, "users.email");
      await expect(emailIssues).toHaveCount(0);

      await typeColumnType(page, "users", "users.email", "citext");
      await expect(emailIssues).toHaveCount(1);
      await expect(emailIssues).toHaveText(
        /users\.email uses citext, which is not a MySQL type; it is kept as a custom type/,
      );
      await expect(emailIssues.getByRole("img", { name: "Warning" })).toBeVisible();
      await expect(
        emailIssues.getByRole("button", { name: "Show on canvas: users" }),
      ).toBeVisible();

      await undo(page);
      await expect(emailIssues).toHaveCount(0);
    });

    test(`CO-03.3 a PostgreSQL custom type keeps its params in the Issues entry (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await openIssuesPanel(page);
      const nameIssues = columnIssues(page, "users.name");
      await expect(nameIssues).toHaveCount(0);

      await typeColumnType(page, "users", "users.name", "ltree(3)");
      await expect(nameIssues).toHaveCount(1);
      await expect(nameIssues).toHaveText(
        /users\.name uses ltree\(3\), which is not a PostgreSQL type; it is kept as a custom type/,
      );
    });
  });
}
