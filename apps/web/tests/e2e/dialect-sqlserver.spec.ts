// SQL Server in the app (DB-15): a new diagram and a driver link can be SQL Server and the status
// bar's menu lists it, `max` is kept as a length, the column templates use its types, the import
// dialog names a script's dialect, two cascading paths to one table are an error, switching to it
// and back is one undo step, and the SQL export writes names in brackets.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { openDiagramFile, tableNode } from "./canvas-diagrams";
import { blogFileText } from "./diagram-files";
import { backButton, backToOptions, pasteAndGoNext, showReview } from "./import-dialog-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

/** A short script with the `GO` lines `sqlcmd` reads. */
const sqlserverScript = `CREATE TABLE [dbo].[authors] (
  [id] [int] IDENTITY(1,1) NOT NULL,
  [name] [nvarchar](80) NOT NULL,
  CONSTRAINT [PK_authors] PRIMARY KEY CLUSTERED ([id] ASC)
)
GO
CREATE TABLE [dbo].[books] (
  [id] [int] IDENTITY(1,1) NOT NULL PRIMARY KEY,
  [author_id] [int] NOT NULL REFERENCES [dbo].[authors] ([id])
)
GO
`;

const railsSchema = `ActiveRecord::Schema[8.1].define(version: 2026_12_01_000000) do
  create_table "gift_cards", force: :cascade do |t|
    t.string "code", null: false
  end
end
`;

const dialectMenuButton = (page: Page, dialectName: string) =>
  page.getByRole("button", { name: `Dialect: ${dialectName}. Change the dialect` });

const issuesPanel = (page: Page) => page.getByRole("tabpanel", { name: "Issues" });

/** Opens the Issues panel when it is closed. */
async function openIssuesPanel(page: Page) {
  const issuesToggle = page.getByRole("button", { name: "Toggle the right panel" });
  if ((await issuesToggle.getAttribute("aria-pressed")) !== "true") {
    await issuesToggle.click();
  }
  await expect(issuesPanel(page)).toBeVisible();
}

type BlogColumn = { id: string; name: string; type: object; auto_increment: boolean };
type BlogTable = { id: string; name: string; columns: BlogColumn[] };
type BlogRelationship = {
  id: string;
  name: string;
  from: { table_id: string; column_ids: string[] };
};
type Blog = {
  id: string;
  dialect: string;
  schema: { tables: BlogTable[]; relationships: BlogRelationship[] };
};

/** Opens the blog after `change` has made it the diagram the test needs. */
async function openBlog(page: Page, change: (blog: Blog) => void) {
  const blog = JSON.parse(blogFileText) as Blog;
  change(blog);
  await openDiagramFile(page, { id: blog.id, text: JSON.stringify(blog) }, "blog");
}

const tableOf = (blog: Blog, tableName: string) =>
  blog.schema.tables.find((table) => table.name === tableName)!;

test("DB-15.1 a new diagram can be SQL Server, and the status bar's menu lists the five databases", async ({
  page,
}) => {
  await page.goto(`${basePath}/`);
  await page.getByRole("button", { name: "New diagram" }).click();
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  await dialog.getByRole("textbox", { name: "Name" }).fill("Library");
  await dialog.getByRole("radio", { name: "SQL Server" }).check();
  await dialog.getByRole("button", { name: "Create" }).click();

  await expect(page.getByTestId("editor-title")).toHaveText("Library");
  await dialectMenuButton(page, "SQL Server").click();
  await expect(page.getByRole("menuitemradio")).toHaveText([
    "PostgreSQL",
    "MySQL",
    "MariaDB",
    "SQLite",
    "SQL Server",
  ]);
  await expect(page.getByRole("menuitemradio", { name: "SQL Server" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  const savedDiagrams = page.getByRole("list", { name: "Your diagrams" });
  await expect(savedDiagrams.getByRole("heading")).toHaveText(["Library"]);
  await expect(savedDiagrams).toContainText("SQL Server");
});

test("DB-15.1 ?driver=sqlsrv starts a new SQL Server diagram without a notice", async ({
  page,
}) => {
  await page.goto(`${basePath}/?driver=sqlsrv`);
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/[^/?]+$`));
  await expect(dialectMenuButton(page, "SQL Server")).toBeVisible();
  await expect(page.getByText("is not a database DBTableSketch knows")).toHaveCount(0);
});

test("DB-15.2 NVARCHAR(MAX) is kept as nvarchar(max) without an issue", async ({ page }) => {
  await page.goto(`${basePath}/?driver=sqlsrv`);
  await expect(dialectMenuButton(page, "SQL Server")).toBeVisible();
  // The editor of a new diagram loads in the background, so T is pressed again until it works.
  await expect(async () => {
    await page.locator("body").press("t");
    await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeFocused({
      timeout: 1000,
    });
  }).toPass({ timeout: 15_000 });
  await openIssuesPanel(page);

  const typeField = page.locator("[data-column-type]").first();
  await typeField.click();
  await typeField.fill("NVARCHAR(MAX)");
  await typeField.press("Tab");
  await expect(typeField).toHaveValue("nvarchar(max)");
  // The change is on the canvas, so the core has checked it.
  await expect(page.locator("[data-table-node]").getByTestId("column-type").first()).toHaveText(
    "nvarchar(max)",
  );
  await expect(issuesPanel(page)).not.toContainText("nvarchar");
});

test("DB-15.3 the Templates menu adds an int identity key and datetime2 times with sysdatetime()", async ({
  page,
}) => {
  await openBlog(page, (blog) => {
    blog.dialect = "sqlserver";
    const oldKey = tableOf(blog, "users").columns[0]!;
    oldKey.name = "user_number";
    oldKey.auto_increment = false;
  });
  const users = tableNode(page, "users");
  await users.locator(".table-header").click();
  const columnList = page.getByRole("list", { name: "Columns of users" });
  await expect(columnList).toBeVisible();
  for (const templateName of ["Id primary key", "Timestamps"]) {
    await page.getByRole("button", { name: "Templates for users" }).click();
    await page.getByRole("menuitem", { name: new RegExp(`^${templateName}`) }).click();
  }

  const canvasRowNamed = (columnName: string) =>
    users.locator("[data-column-row]").filter({ has: page.getByText(columnName, { exact: true }) });
  const idRow = canvasRowNamed("id");
  await expect(idRow.getByTestId("column-type")).toHaveText("int");
  await expect(idRow.locator("[data-key-icon='primary']")).toHaveCount(1);
  await expect(idRow.locator("[data-auto-increment]")).toHaveCount(1);
  for (const columnName of ["created_at", "updated_at"]) {
    const timestampRow = canvasRowNamed(columnName);
    await expect(timestampRow.getByTestId("column-type")).toHaveText("datetime2");
    await expect(timestampRow.locator("[data-default-value]")).toHaveAttribute(
      "title",
      "Default sysdatetime()",
    );
  }

  await columnList.locator("[data-column-attributes-toggle]").first().click();
  await expect(
    columnList
      .getByRole("group", { name: "Attributes of id" })
      .getByRole("checkbox", { name: /^Identity/ }),
  ).toBeChecked();
});

test("DB-15.6 the import dialog shows SQL Server for a script with GO lines, and leaves it out for a schema.rb", async ({
  page,
}) => {
  await openBlog(page, (blog) => {
    blog.dialect = "sqlserver";
  });
  await page.keyboard.press("ControlOrMeta+i");
  const dialog = page.getByRole("dialog", { name: "Import" });
  await pasteAndGoNext(dialog, sqlserverScript);
  const dialectSelect = dialog.getByRole("combobox", { name: /^SQL dialect/ });
  await expect(dialectSelect).toHaveValue("sqlserver");
  await expect(dialectSelect.locator("option:checked")).toHaveText("SQL Server");
  await showReview(dialog);
  await expect(dialog.locator("[data-import-counts]")).toHaveText(/^2 tables, 4 columns/);

  await backToOptions(dialog);
  await backButton(dialog).click();
  await pasteAndGoNext(dialog, railsSchema);
  const databaseSelect = dialog.getByRole("combobox", { name: /^Database/ });
  await expect(databaseSelect).toBeVisible();
  await expect(databaseSelect.locator('option[value="sqlserver"]')).toHaveCount(0);
  await showReview(dialog);
  await expect(dialog.locator("[data-import-counts]")).toHaveText(/^1 table, 2 columns/);
});

test("DB-15.7 the SQL export downloads a file with names in brackets", async ({ page }) => {
  await openBlog(page, (blog) => {
    blog.dialect = "sqlserver";
  });
  await page.keyboard.press("ControlOrMeta+e");
  const exportDialog = page.getByRole("dialog", { name: "Export" });
  await exportDialog.getByText("SQL Server", { exact: true }).click();
  const downloadPromise = page.waitForEvent("download");
  await exportDialog.getByRole("button", { name: "Download" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/-sql-server\.sql$/);
  const sql = readFileSync(await download.path(), "utf8");
  expect(sql).toContain("CREATE TABLE [users] (");
  expect(sql).toContain("[id] bigint IDENTITY(1,1) NOT NULL");
  expect(sql).toContain("REFERENCES [users] ([id])");
});

test("DB-15.8 two cascading paths to one table are one error in the Issues panel", async ({
  page,
}) => {
  await openBlog(page, (blog) => {
    blog.dialect = "sqlserver";
    const posts = tableOf(blog, "posts");
    const author = posts.columns.find((column) => column.name === "user_id")!;
    const editor = {
      ...author,
      id: "01a2291d-7571-7139-b877-57b368dd62ff",
      name: "editor_id",
    };
    posts.columns.push(editor);
    const userPosts = blog.schema.relationships[0]!;
    blog.schema.relationships.push({
      ...userPosts,
      id: "01a2291d-7571-713c-92d8-485eb53d0fff",
      name: "edited_posts",
      from: { ...userPosts.from, column_ids: [editor.id] },
    });
  });
  await openIssuesPanel(page);
  await expect(
    issuesPanel(page).locator("li", {
      hasText: "posts is reached from users by two cascading foreign keys",
    }),
  ).toHaveCount(1);
});

test("DB-15.9 switching from PostgreSQL turns a uuid key into uniqueidentifier, and an undo brings it back", async ({
  page,
}) => {
  await openBlog(page, (blog) => {
    const key = tableOf(blog, "users").columns[0]!;
    key.type = { name: "uuid", params: [], array_dims: 0 };
    key.auto_increment = false;
  });
  const keyType = tableNode(page, "users").getByTestId("column-type").first();
  await expect(keyType).toHaveText("uuid");

  await dialectMenuButton(page, "PostgreSQL").click();
  await page.getByRole("menuitemradio", { name: "SQL Server" }).click();
  await expect(dialectMenuButton(page, "SQL Server")).toBeVisible();
  await expect(keyType).toHaveText("uniqueidentifier");

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ControlOrMeta+z");
  await expect(dialectMenuButton(page, "PostgreSQL")).toBeVisible();
  await expect(keyType).toHaveText("uuid");
});
