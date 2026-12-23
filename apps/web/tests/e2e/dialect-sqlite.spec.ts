// SQLite in the app (DB-10): a new diagram and a driver link can be SQLite and the status bar's
// menu lists it, the type picker names each type's affinity, any other type name is kept with the
// affinity SQLite gives it, auto increment is offered only on a table's whole integer key, and
// the import dialog names the dialect of a `.schema` output.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { openDiagramFile, tableNode } from "./canvas-diagrams";
import { blogFileText } from "./diagram-files";

test.use({ viewport: { width: 1600, height: 1000 } });

/** What `sqlite3 library.db .schema` prints for two tables. */
const sqliteSchemaSql = `CREATE TABLE authors (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL);
CREATE TABLE sqlite_sequence(name,seq);
CREATE TABLE books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  author_id INTEGER NOT NULL REFERENCES authors (id)
);
`;

/** The type catalog's names, as DB-10.2 lists them. */
const catalogTypeNames = [
  "bigint",
  "blob",
  "boolean",
  "date",
  "datetime",
  "decimal",
  "double",
  "float",
  "int",
  "integer",
  "numeric",
  "real",
  "text",
  "varchar",
];

const dialectMenuButton = (page: Page, dialectName: string) =>
  page.getByRole("button", { name: `Dialect: ${dialectName}. Change the dialect` });

const issuesPanel = (page: Page) => page.getByRole("complementary", { name: "Issues" });

const typeList = (page: Page) => page.getByRole("listbox", { name: "Column types" });

/** Starts a SQLite diagram from its driver link and adds a table; returns its key's type field. */
async function openNewTable(page: Page) {
  await page.goto(`${basePath}/?driver=sqlite`);
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/[^/?]+$`));
  await expect(dialectMenuButton(page, "SQLite")).toBeVisible();
  // The editor of a new diagram loads in the background, so T is pressed again until it works.
  await expect(async () => {
    await page.locator("body").press("t");
    await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeFocused({
      timeout: 1000,
    });
  }).toPass({ timeout: 15_000 });
  return page.locator("[data-column-type]").first();
}

type BlogColumn = { name: string; type: object; auto_increment: boolean };
type BlogTable = { name: string; columns: BlogColumn[] };

/** The blog as a SQLite diagram: `users` has an `integer` key, `posts` a `text` one. */
async function openSqliteBlog(page: Page) {
  const blog = JSON.parse(blogFileText);
  blog.dialect = "sqlite";
  const keyTypes: Record<string, string> = { users: "integer", posts: "text" };
  for (const table of blog.schema.tables as BlogTable[]) {
    for (const column of table.columns) {
      column.auto_increment = false;
      if (column.name === "id") {
        column.type = { name: keyTypes[table.name], params: [], array_dims: 0 };
      }
    }
  }
  await openDiagramFile(page, { id: blog.id, text: JSON.stringify(blog) }, "blog");
}

/** Opens a table in the Tables list and its `id` column's attributes row. */
async function openKeyAttributes(page: Page, tableName: string) {
  await tableNode(page, tableName).locator(".table-header").click();
  const columnList = page.getByRole("list", { name: `Columns of ${tableName}` });
  await expect(columnList).toBeVisible();
  await columnList.locator("[data-column-attributes-toggle]").first().click();
  const attributesRow = columnList.getByRole("group", { name: "Attributes of id" });
  await expect(attributesRow.getByRole("textbox", { name: "Default" })).toBeVisible();
  return attributesRow;
}

test("DB-10.1 a new diagram can be SQLite, and the status bar's menu lists it", async ({
  page,
}) => {
  await page.goto(`${basePath}/`);
  await page.getByRole("button", { name: "New diagram" }).click();
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  await dialog.getByRole("textbox", { name: "Name" }).fill("Library");
  await dialog.getByRole("radio", { name: "SQLite" }).check();
  await dialog.getByRole("button", { name: "Create" }).click();

  await expect(page.getByTestId("editor-title")).toHaveText("Library");
  await dialectMenuButton(page, "SQLite").click();
  await expect(page.getByRole("menuitemradio")).toHaveText([
    "PostgreSQL",
    "MySQL",
    "MariaDB",
    "SQLite",
    "SQL Server",
  ]);
  await expect(page.getByRole("menuitemradio", { name: "SQLite" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  const savedDiagrams = page.getByRole("list", { name: "Your diagrams" });
  await expect(savedDiagrams.getByRole("heading")).toHaveText(["Library"]);
  await expect(savedDiagrams).toContainText("SQLite");
});

test("DB-10.1 ?driver=sqlite starts a new SQLite diagram without a notice", async ({ page }) => {
  await page.goto(`${basePath}/?driver=sqlite`);
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/[^/?]+$`));
  await expect(dialectMenuButton(page, "SQLite")).toBeVisible();
  await expect(page.getByText("is not a database DBTableSketch knows")).toHaveCount(0);
});

test("DB-10.2 the type picker lists SQLite's types, each with its affinity", async ({ page }) => {
  const typeField = await openNewTable(page);
  await typeField.click();
  const options = typeList(page).getByRole("option");
  await expect(options).toHaveCount(catalogTypeNames.length);
  const listedNames = (await options.locator("> span:first-child").allTextContents()).map((text) =>
    text.replace(/\(.*\)/, "").trim(),
  );
  expect(listedNames.sort()).toEqual(catalogTypeNames);
  for (const optionText of await options.allTextContents()) {
    expect(optionText).toMatch(/(integer|text|blob|real|numeric) affinity\s*$/);
  }
  await expect(options.filter({ hasText: /^\s*integer/ })).toContainText("integer affinity");
  await expect(options.filter({ hasText: /^\s*varchar/ })).toContainText("text affinity");
});

test("DB-10.3 another type name is kept with its affinity in the tooltip and no issue", async ({
  page,
}) => {
  const typeField = await openNewTable(page);
  await expect(typeField).toHaveAttribute("title", "integer: integer affinity");
  const issuesToggle = page.getByRole("button", { name: "Toggle the issues panel" });
  if ((await issuesToggle.getAttribute("aria-pressed")) !== "true") {
    await issuesToggle.click();
  }
  await expect(issuesPanel(page)).toBeVisible();

  await typeField.click();
  await typeField.fill("unsigned big int");
  await expect(typeList(page)).toContainText(
    "SQLite takes any type name; this one has integer affinity",
  );
  await typeField.press("Tab");
  await expect(typeField).toHaveValue("unsigned big int");
  await expect(typeField).toHaveAttribute("title", "unsigned big int: integer affinity");
  // The change is on the canvas, so the core has checked it.
  await expect(page.locator("[data-table-node]").getByTestId("column-type").first()).toHaveText(
    "unsigned big int",
  );
  await expect(issuesPanel(page)).not.toContainText("unsigned big int");
});

test("DB-10.4 auto increment is offered on a whole integer key only, and exports AUTOINCREMENT", async ({
  page,
}) => {
  await openSqliteBlog(page);
  const textKeyAttributes = await openKeyAttributes(page, "posts");
  await expect(textKeyAttributes.getByRole("checkbox")).toHaveCount(0);

  const integerKeyAttributes = await openKeyAttributes(page, "users");
  const autoIncrement = integerKeyAttributes.getByRole("checkbox", {
    name: "Auto increment",
    exact: true,
  });
  await autoIncrement.check();
  await expect(tableNode(page, "users").locator("[data-auto-increment]")).toHaveText("AI");

  await page.keyboard.press("ControlOrMeta+e");
  const exportDialog = page.getByRole("dialog", { name: "Export" });
  await exportDialog.getByText("SQLite", { exact: true }).click();
  const downloadPromise = page.waitForEvent("download");
  await exportDialog.getByRole("button", { name: "Download" }).click();
  const sql = readFileSync(await (await downloadPromise).path(), "utf8");
  expect(sql.match(/INTEGER PRIMARY KEY AUTOINCREMENT/g)).toHaveLength(1);
  await expect(exportDialog).toBeHidden();

  // A second key column: the key is taken off `id`, then set on both columns together.
  const columnList = page.getByRole("list", { name: "Columns of users" });
  await columnList.getByRole("button", { name: /^Key type of id/ }).click();
  await page.getByRole("menuitemradio", { name: "No key" }).click();
  await expect(tableNode(page, "users").locator("[data-auto-increment]")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+Quote");
  const newIndex = page.getByRole("group", { name: "New index" });
  await newIndex.getByRole("combobox").selectOption({ label: "Primary key" });
  for (const columnName of ["id", "email"]) {
    await newIndex.getByRole("button", { name: columnName, exact: true }).click();
  }
  await newIndex.getByRole("button", { name: "Add", exact: true }).click();
  await expect(newIndex).toHaveCount(0);
  await expect(integerKeyAttributes.getByRole("textbox", { name: "Default" })).toBeVisible();
  await expect(autoIncrement).toHaveCount(0);
});

test("DB-10.7 the import dialog shows SQLite as the dialect of a .schema output", async ({
  page,
}) => {
  await openSqliteBlog(page);
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = page.getByRole("dialog", { name: "Import" });
  await dialog.getByLabel("SQL, DBML, schema.rb or diagram file").fill(sqliteSchemaSql);
  await dialog.getByRole("button", { name: "Read" }).click();
  await expect(dialog.locator("[data-import-counts]")).toHaveText(/^2 tables, 4 columns/);

  const dialectSelect = dialog.getByRole("combobox", { name: /^SQL dialect/ });
  await expect(dialectSelect).toHaveValue("sqlite");
  await expect(dialectSelect.locator("option:checked")).toHaveText("SQLite");
});
