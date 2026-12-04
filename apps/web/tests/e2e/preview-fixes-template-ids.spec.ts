// Column templates after a rename (CO-21.1), the same steps on the design preview and on the
// real editor (CV-19): renaming a table's id column and then adding the Id primary key template
// adds a second column of its own, so both are listed as distinct rows in the Tables list and on
// the canvas. The preview once gave the new column the renamed one's id.
import { expect, test, type Page } from "@playwright/test";

import { card, openSample, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const columnEditorRows = (page: Page, tableName: string) =>
  page
    .getByRole("list", { name: `Columns of ${tableName}` })
    .locator(":scope > [data-column-editor]");

/** The table's columns in the Tables list, in order, as name and typed type. */
async function listedColumns(page: Page, tableName: string): Promise<string[]> {
  return columnEditorRows(page, tableName).evaluateAll((rows) =>
    rows.map((row) => {
      const name = row.querySelector<HTMLInputElement>("[data-column-name]")?.value ?? "";
      const type = row.querySelector<HTMLInputElement>("[data-column-type]")?.value ?? "";
      return `${name} ${type}`;
    }),
  );
}

/** The ids the rows carry, in the Tables list or on the canvas. */
async function rowIds(page: Page, tableName: string, side: "list" | "canvas"): Promise<string[]> {
  const rows =
    side === "list"
      ? columnEditorRows(page, tableName)
      : card(page, tableName).locator("[data-column-row]");
  const attribute = side === "list" ? "data-column-editor" : "data-column-row";
  return rows.evaluateAll(
    (elements, attributeName) =>
      elements.map((element) => element.getAttribute(attributeName) ?? ""),
    attribute,
  );
}

for (const side of sides) {
  test(`CO-21.1 after renaming the id column, the Id primary key template adds a distinct id column (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await card(page, "users").locator('[data-column-row="users.email"]').dblclick();
    await expect
      .poll(async () => (await listedColumns(page, "users")).map((column) => column.split(" ")[0]))
      .toEqual(["id", "email", "name", "phone", "created_at"]);

    const idName = page.getByRole("textbox", { name: "Name of column id" });
    await idName.fill("legacy_id");
    await idName.press("Enter");
    await expect(page.getByRole("textbox", { name: "Name of column legacy_id" })).toBeVisible();

    await page.getByRole("button", { name: "Templates for users" }).click();
    await page.getByRole("menuitem", { name: /^Id primary key/ }).click();

    await expect
      .poll(async () => (await listedColumns(page, "users")).map((column) => column.split(" ")[0]))
      .toEqual(["id", "legacy_id", "email", "name", "phone", "created_at"]);
    await expect(page.getByRole("textbox", { name: "Name of column id" })).toHaveCount(1);
    await expect(page.getByRole("textbox", { name: "Name of column legacy_id" })).toHaveCount(1);
    for (const rowSide of ["list", "canvas"] as const) {
      const ids = await rowIds(page, "users", rowSide);
      expect(ids).toHaveLength(6);
      expect(new Set(ids).size).toBe(6);
    }
    await expect(
      card(page, "users").locator("[data-column-row]").getByText("id", { exact: true }),
    ).toHaveCount(1);
    await expect(
      card(page, "users").locator("[data-column-row]").getByText("legacy_id", { exact: true }),
    ).toHaveCount(1);
  });
}
