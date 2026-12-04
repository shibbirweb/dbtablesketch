// Column templates (CO-21.1), the same steps on the design preview and on the real editor
// (CV-19): the Templates menu beside Add column adds an id primary key, timestamps or deleted_at
// in the diagram's types, skips the columns the table has with a message, and each pick is one
// undo step. The online shop is PostgreSQL, the blog MySQL.
import { expect, test, type Page } from "@playwright/test";

import { card, openSample, sides } from "./canvas-behavior-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const columnList = (page: Page, tableName: string) =>
  page.getByRole("list", { name: `Columns of ${tableName}` });

/** The table's columns in the Tables list, in order, as name and typed type. */
async function listedColumns(page: Page, tableName: string): Promise<string[]> {
  return columnList(page, tableName)
    .locator(":scope > [data-column-editor]")
    .evaluateAll((rows) =>
      rows.map((row) => {
        const name = row.querySelector<HTMLInputElement>("[data-column-name]")?.value ?? "";
        const type = row.querySelector<HTMLInputElement>("[data-column-type]")?.value ?? "";
        return `${name} ${type}`;
      }),
    );
}

/** The table's columns once the Tables list shows them, checked by name. */
async function startingColumns(
  page: Page,
  tableName: string,
  columnNames: string[],
): Promise<string[]> {
  await expect
    .poll(async () => (await listedColumns(page, tableName)).map((column) => column.split(" ")[0]))
    .toEqual(columnNames);
  return listedColumns(page, tableName);
}

/** A column's row on the canvas, found by its name. */
const canvasRowNamed = (page: Page, tableId: string, columnName: string) =>
  card(page, tableId)
    .locator("[data-column-row]")
    .filter({ has: page.getByText(columnName, { exact: true }) });

const alreadyThereMessage = (page: Page) =>
  page.locator("[data-sonner-toast]").filter({ hasText: "The table has these columns already." });

/** Picks a template from the table's Templates menu. */
async function addTemplate(page: Page, tableName: string, templateName: string) {
  await page.getByRole("button", { name: `Templates for ${tableName}` }).click();
  await page.getByRole("menuitem", { name: new RegExp(`^${templateName}`) }).click();
}

/** Undoes the last change with the keyboard, from outside any field. */
async function undo(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ControlOrMeta+z");
}

for (const side of sides) {
  test.describe(`column templates on the ${side} page`, () => {
    test(`CO-21.1 on PostgreSQL the id key is a uuid with gen_random_uuid() on top taking the primary key, timestamps are timestamptz with now(), deleted_at is nullable, each one undo step (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await card(page, "user_profiles")
        .locator('[data-column-row="user_profiles.display_name"]')
        .dblclick();
      const before = await startingColumns(page, "user_profiles", [
        "user_id",
        "display_name",
        "avatar_url",
        "birthday",
      ]);

      await addTemplate(page, "user_profiles", "Id primary key");
      await expect.poll(() => listedColumns(page, "user_profiles")).toEqual(["id uuid", ...before]);
      await expect(page.getByRole("button", { name: "Key type of id: Primary key" })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Key type of user_id: Primary key" }),
      ).toHaveCount(0);
      const idRow = canvasRowNamed(page, "user_profiles", "id");
      await expect(idRow.locator("[data-key-icon='primary']")).toHaveCount(1);
      await expect(idRow.locator("[data-default-value]")).toHaveAttribute(
        "title",
        "Default gen_random_uuid()",
      );
      await expect(idRow.getByTestId("column-type")).toHaveText("uuid");

      await addTemplate(page, "user_profiles", "Timestamps");
      await addTemplate(page, "user_profiles", "Soft delete");
      await expect
        .poll(() => listedColumns(page, "user_profiles"))
        .toEqual([
          "id uuid",
          ...before,
          "created_at timestamptz",
          "updated_at timestamptz",
          "deleted_at timestamptz",
        ]);
      for (const columnName of ["created_at", "updated_at"]) {
        const timestampRow = canvasRowNamed(page, "user_profiles", columnName);
        await expect(timestampRow.locator("[data-default-value]")).toHaveAttribute(
          "title",
          "Default now()",
        );
        await expect(timestampRow.getByTestId("column-type")).toHaveText("timestamptz");
      }
      const deletedAtRow = canvasRowNamed(page, "user_profiles", "deleted_at");
      await expect(deletedAtRow.getByTestId("column-type")).toHaveText("timestamptz?");
      await expect(deletedAtRow.locator("[data-default-value]")).toHaveCount(0);

      // One undo step each: deleted_at, then both timestamps, then the id key.
      await undo(page);
      await expect
        .poll(() => listedColumns(page, "user_profiles"))
        .toEqual(["id uuid", ...before, "created_at timestamptz", "updated_at timestamptz"]);
      await undo(page);
      await expect.poll(() => listedColumns(page, "user_profiles")).toEqual(["id uuid", ...before]);
      await undo(page);
      await expect.poll(() => listedColumns(page, "user_profiles")).toEqual(before);
      await expect(
        page.getByRole("button", { name: "Key type of user_id: Primary key" }),
      ).toBeVisible();
    });

    test(`CO-21.1 columns the table has are skipped, and a template it has whole changes nothing and says so (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
      await card(page, "users").locator('[data-column-row="users.email"]').dblclick();
      const before = await startingColumns(page, "users", [
        "id",
        "email",
        "name",
        "phone",
        "created_at",
      ]);

      // users has created_at: only updated_at is added.
      await addTemplate(page, "users", "Timestamps");
      await expect
        .poll(() => listedColumns(page, "users"))
        .toEqual([...before, "updated_at timestamptz"]);
      await expect(alreadyThereMessage(page)).toHaveCount(0);

      // It has them all now, and it has an id: nothing changes, with the preview's message.
      await addTemplate(page, "users", "Timestamps");
      await expect(alreadyThereMessage(page)).toBeVisible();
      await addTemplate(page, "users", "Id primary key");
      await expect
        .poll(() => listedColumns(page, "users"))
        .toEqual([...before, "updated_at timestamptz"]);

      // Nothing was added as an undo step: one undo takes updated_at away again.
      await undo(page);
      await expect.poll(() => listedColumns(page, "users")).toEqual(before);
    });

    test(`CO-21.1 on MySQL the id key is an unsigned auto-increment int, timestamps are datetime with CURRENT_TIMESTAMP and deleted_at is a nullable datetime (${side})`, async ({
      page,
    }) => {
      await openSample(page, side, "blog");
      await card(page, "author_profiles")
        .locator('[data-column-row="author_profiles.bio"]')
        .dblclick();
      const before = await startingColumns(page, "author_profiles", [
        "user_id",
        "bio",
        "website",
        "social_links",
      ]);

      await addTemplate(page, "author_profiles", "Id primary key");
      await addTemplate(page, "author_profiles", "Timestamps");
      await addTemplate(page, "author_profiles", "Soft delete");
      await expect
        .poll(() => listedColumns(page, "author_profiles"))
        .toEqual([
          "id int",
          ...before,
          "created_at datetime",
          "updated_at datetime",
          "deleted_at datetime",
        ]);
      await expect(page.getByRole("button", { name: "Key type of id: Primary key" })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Key type of user_id: Primary key" }),
      ).toHaveCount(0);

      const idRow = canvasRowNamed(page, "author_profiles", "id");
      await expect(idRow.locator("[data-auto-increment]")).toHaveText("AI");
      await expect(idRow.locator("[data-default-value]")).toHaveCount(0);
      await expect(idRow.getByTestId("column-type")).toHaveText(/^int\s+unsigned$/);
      for (const columnName of ["created_at", "updated_at"]) {
        const timestampRow = canvasRowNamed(page, "author_profiles", columnName);
        await expect(timestampRow.locator("[data-default-value]")).toHaveAttribute(
          "title",
          "Default CURRENT_TIMESTAMP",
        );
        await expect(timestampRow.getByTestId("column-type")).toHaveText("datetime");
      }
      await expect(
        canvasRowNamed(page, "author_profiles", "deleted_at").getByTestId("column-type"),
      ).toHaveText("datetime?");
    });
  });
}
