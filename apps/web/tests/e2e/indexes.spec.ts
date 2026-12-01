// Indexes on the real canvas and in the Tables list, through the core (01-canvas-editor.md, IX):
// key icons on the rows, composite indexes, the index section and Add index. What SQL export
// writes for index names (IX-05) is proven in
// src/lib/core/ts-core/relationship-acceptance.test.ts.
import { readFileSync } from "node:fs";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { chooseMenuItem, openDiagramFile, tableNode } from "./canvas-diagrams";
import { blogFileText } from "./diagram-files";

type SavedIndex = { id: string; kind: string; name: string | null; parts: { column_id: string }[] };
type SavedDiagram = {
  schema: {
    tables: { name: string; columns: { id: string; name: string }[]; indexes: SavedIndex[] }[];
  };
};

/** The blog with posts given a third column, `title`, so composite indexes have a choice. */
async function openBlog(page: Page) {
  const blog = JSON.parse(blogFileText);
  const posts = blog.schema.tables.find((table: { name: string }) => table.name === "posts");
  posts.columns.push({
    ...posts.columns[0],
    id: "01a2291d-7571-7139-b877-57b368dd6299",
    name: "title",
    primary_key: false,
    type: { name: "text", params: [], array_dims: 0 },
  });
  await openDiagramFile(page, { id: blog.id, text: JSON.stringify(blog) }, "blog");
}

async function savedTable(page: Page, tableName: string) {
  const downloading = page.waitForEvent("download");
  await chooseMenuItem(page, "File", "Save to file");
  const saved = JSON.parse(readFileSync(await (await downloading).path(), "utf8")) as SavedDiagram;
  return saved.schema.tables.find((table) => table.name === tableName)!;
}

async function openTable(page: Page, tableName: string) {
  await tableNode(page, tableName).locator(".table-header").click();
  await expect(page.getByRole("list", { name: `Columns of ${tableName}` })).toBeVisible();
}

const indexSection = (page: Page, tableName: string) =>
  page.getByRole("region", { name: `Indexes of ${tableName}` });
const draftRow = (page: Page) => page.getByRole("group", { name: "New index" });

async function addIndex(page: Page, kind: string, columnNames: string[], isRefused = false) {
  await page.keyboard.press("ControlOrMeta+Quote");
  await expect(draftRow(page)).toBeVisible();
  await draftRow(page).getByRole("combobox", { name: "Type of index New index" }).selectOption({
    label: kind,
  });
  for (const columnName of columnNames) {
    await draftRow(page).getByRole("button", { name: columnName, exact: true }).click();
  }
  await draftRow(page).getByRole("button", { name: "Add", exact: true }).click();
  if (!isRefused) {
    await expect(draftRow(page)).toHaveCount(0);
  }
}

function canvasRow(page: Page, tableName: string, columnName: string): Locator {
  return tableNode(page, tableName).locator("[data-column-row]", {
    has: page.getByText(columnName, { exact: true }),
  });
}

test.describe("indexes", () => {
  test("IX-01.1 Primary key, Unique and Index on a column show a key, unique or index icon on its row", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "users");
    const keyTypeButton = () =>
      page
        .getByRole("list", { name: "Columns of users" })
        .getByRole("button", { name: /^Key type of email/ });
    for (const [keyType, icon] of [
      ["Unique", "unique"],
      ["Index", "index"],
      ["Primary key", "primary"],
    ] as const) {
      await keyTypeButton().click();
      await page.getByRole("menuitemradio", { name: keyType }).click();
      await expect(
        canvasRow(page, "users", "email").locator(`[data-key-icon="${icon}"]`),
      ).toBeVisible();
    }
    // Primary key moved from id to email, as CO-02.3 has it.
    await expect(canvasRow(page, "users", "id").locator("[data-key-icon]")).toHaveCount(0);
    const users = await savedTable(page, "users");
    expect(users.indexes).toEqual([]);
  });

  test("IX-02.1 Add index (Ctrl/Cmd+') opens a row where two or more columns and a type are picked", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "posts");
    await page.keyboard.press("ControlOrMeta+Quote");
    await expect(draftRow(page)).toBeVisible();
    const add = draftRow(page).getByRole("button", { name: "Add", exact: true });
    await draftRow(page).getByRole("button", { name: "user_id", exact: true }).click();
    await expect(add).toBeDisabled();
    await draftRow(page).getByRole("button", { name: "title", exact: true }).click();
    await draftRow(page).getByRole("combobox").selectOption({ label: "Unique" });
    await add.click();
    await expect(draftRow(page)).toHaveCount(0);
    await expect(indexSection(page, "posts").locator("[data-index-columns]")).toHaveText(
      "(user_id, title)",
    );
    const posts = await savedTable(page, "posts");
    const added = posts.indexes.find((index) => index.parts.length === 2)!;
    expect(added.kind).toBe("unique");
    expect(
      added.parts.map((part) => posts.columns.find((column) => column.id === part.column_id)?.name),
    ).toEqual(["user_id", "title"]);
  });

  test("IX-02.2 a second primary key in a table is refused with a clear message", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "posts");
    await addIndex(page, "Primary key", ["user_id", "title"], true);
    await expect(
      page.getByText(
        "Table posts already has a primary key (its column id); a table can have only one",
      ),
    ).toBeVisible();
    await expect(draftRow(page)).toBeVisible();
    expect(
      (await savedTable(page, "posts")).indexes.every((index) => index.kind !== "primary"),
    ).toBe(true);
  });

  test("IX-03.1 composite indexes show in their own section, hidden when there are none, and reorder by drag", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "posts");
    // posts' only index is user_id's own Index key type: no section.
    await expect(indexSection(page, "posts")).toHaveCount(0);
    await addIndex(page, "Index", ["user_id", "title"]);
    await addIndex(page, "Unique", ["title", "id"]);
    const rows = indexSection(page, "posts").locator("[data-index-columns]");
    await expect(rows).toHaveText(["(user_id, title)", "(title, id)"]);
    const second = indexSection(page, "posts").locator("[data-index-editor]").nth(1);
    await second.hover();
    const grip = (await second.locator("[data-index-grip]").boundingBox())!;
    const first = (await indexSection(page, "posts")
      .locator("[data-index-editor]")
      .first()
      .boundingBox())!;
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2, first.y - 10, { steps: 8 });
    await expect(indexSection(page, "posts").locator("[data-index-drop-slot]")).toBeVisible();
    await page.mouse.up();
    await expect(rows).toHaveText(["(title, id)", "(user_id, title)"]);
    const posts = await savedTable(page, "posts");
    expect(
      posts.indexes.filter((index) => index.parts.length === 2).map((index) => index.kind),
    ).toEqual(["unique", "index"]);
  });

  test("IX-04.1 Ctrl/Cmd+' adds an index to the selected table, or the one edited last when none is", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "users");
    await page.keyboard.press("ControlOrMeta+Quote");
    await expect(
      indexSection(page, "users").getByRole("group", { name: "New index" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    // Edit posts, then clear the selection: the shortcut opens the row in posts.
    await openTable(page, "posts");
    const titleName = page.getByRole("textbox", { name: "Name of column title" });
    await titleName.fill("headline");
    await titleName.press("Tab");
    await expect(page.getByRole("textbox", { name: "Name of column headline" })).toBeVisible();
    await page.locator(".svelte-flow__pane").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("ControlOrMeta+Quote");
    await expect(
      indexSection(page, "posts").getByRole("group", { name: "New index" }),
    ).toBeVisible();
  });
});
