// Columns on the real canvas, through the core (01-canvas-editor.md, CO): adding, the column
// rows in the Tables list, the type picker, the attributes row, enum values, comments, reordering,
// deleting, the selected column and text fields. What SQL export writes for each is proven in
// src/lib/core/ts-core/column-acceptance.test.ts.
import { expect, test, type Locator, type Page } from "@playwright/test";

import { chooseMenuItem, openDiagramFile, tableNode, waitForCanvas } from "./canvas-diagrams";
import { blogFileText, downloadWithSaveAs, saveInBrowser } from "./diagram-files";

type SavedColumn = {
  id: string;
  name: string;
  type: { name: string; params: (number | string)[]; array_dims: number; values?: string[] };
  nullable: boolean;
  primary_key: boolean;
  unique: boolean;
  auto_increment: boolean;
  unsigned: boolean;
  default: { kind: string; value?: unknown } | null;
  comment: string;
};

type SavedDiagram = {
  schema: {
    tables: {
      id: string;
      name: string;
      columns: SavedColumn[];
      indexes: { kind: string; parts: { column_id: string }[] }[];
    }[];
    relationships: unknown[];
  };
};

/** Opens the blog (users: id, email; posts: id, user_id) in a dialect. */
async function openBlog(page: Page, dialect: "postgresql" | "mysql" = "postgresql") {
  const blog = JSON.parse(blogFileText) as { id: string; dialect: string };
  blog.dialect = dialect;
  await openDiagramFile(page, { id: blog.id, text: JSON.stringify(blog) }, "blog");
}

async function savedDiagram(page: Page): Promise<SavedDiagram> {
  return JSON.parse(await downloadWithSaveAs(page)) as SavedDiagram;
}

async function savedColumn(page: Page, tableName: string, columnName: string) {
  const table = (await savedDiagram(page)).schema.tables.find((saved) => saved.name === tableName);
  return table?.columns.find((column) => column.name === columnName);
}

const statusBar = (page: Page) => page.getByTestId("status-bar");
const columnList = (page: Page, tableName: string) =>
  page.getByRole("list", { name: `Columns of ${tableName}` });

/** Opens a table in the Tables list by clicking its header on the canvas. */
async function openTable(page: Page, tableName: string) {
  await tableNode(page, tableName).locator(".table-header").click();
  await expect(columnList(page, tableName)).toBeVisible();
}

function columnRow(page: Page, tableName: string, columnName: string): Locator {
  return columnList(page, tableName).locator("[data-column-editor]", {
    has: page.getByRole("textbox", { name: `Name of column ${columnName}` }),
  });
}

const typeField = (page: Page, columnName: string) =>
  page.getByRole("combobox", { name: `Type of column ${columnName}` });

/** Types a column type and leaves the field, which saves it. */
async function setType(page: Page, columnName: string, typeText: string) {
  const field = typeField(page, columnName);
  await field.fill(typeText);
  await field.press("Tab");
}

async function openAttributes(page: Page, tableName: string, columnName: string) {
  await columnRow(page, tableName, columnName)
    .getByRole("button", { name: `More actions for column ${columnName}` })
    .click();
  await page.getByRole("menuitem", { name: "Attributes" }).click();
  const panel = page.getByRole("group", { name: `Attributes of ${columnName}` });
  await expect(panel).toBeVisible();
  return panel;
}

function canvasRow(page: Page, tableName: string, columnName: string): Locator {
  return tableNode(page, tableName).locator("[data-column-row]", {
    has: page.getByText(columnName, { exact: true }),
  });
}

test.describe("columns", () => {
  test("CO-01.1 Add column adds a column at the bottom of the open table and focuses its name", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "users");
    await columnList(page, "users")
      .locator("..")
      .getByRole("button", { name: "Add column" })
      .click();
    const nameField = page.getByRole("textbox", { name: "Name of column column_3" });
    await expect(nameField).toBeFocused();
    expect(
      await nameField.evaluate((input: HTMLInputElement) => [
        input.selectionStart,
        input.selectionEnd,
      ]),
    ).toEqual([0, 8]);
    await page.keyboard.type("created_at");
    await page.keyboard.press("Enter");
    await expect(tableNode(page, "users").locator("[data-column-row]")).toHaveText([
      /id/,
      /email/,
      /created_at/,
    ]);
    // Ctrl/Cmd+Enter adds another one at the bottom of the selected table.
    await page.keyboard.press("Escape");
    await tableNode(page, "users").locator(".table-header").click();
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(page.getByRole("textbox", { name: "Name of column column_4" })).toBeFocused();
    await expect(statusBar(page)).toContainText("6 columns");
  });

  test("CO-01.2 with no table selected, Ctrl/Cmd+Enter adds the column to the table edited last", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "posts");
    const userId = typeField(page, "user_id");
    await setType(page, "user_id", "integer");
    await expect(userId).toHaveValue("integer");
    await page.locator(".svelte-flow__pane").click({ position: { x: 20, y: 20 } });
    await expect(tableNode(page, "posts")).not.toHaveClass(/selected/);
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(page.getByRole("textbox", { name: "Name of column column_3" })).toBeFocused();
    await expect(tableNode(page, "posts").locator("[data-column-row]")).toHaveCount(3);
    await expect(tableNode(page, "users").locator("[data-column-row]")).toHaveCount(2);
  });

  test("CO-02.1 each column row has its name, type, a nullable toggle and a key type", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "users");
    const row = columnRow(page, "users", "email");
    await expect(row.getByRole("textbox", { name: "Name of column email" })).toHaveValue("email");
    await expect(typeField(page, "email")).toHaveValue("varchar(255)");
    await expect(row.getByRole("button", { name: "email can be null" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await row.getByRole("button", { name: "Key type of email: Unique" }).click();
    await expect(page.getByRole("menuitemradio")).toHaveText([
      "Primary key",
      "Unique",
      "Index",
      "No key",
    ]);
    await page.keyboard.press("Escape");
    await row.getByRole("textbox", { name: "Name of column email" }).fill("login");
    await row.getByRole("textbox", { name: "Name of column email" }).press("Enter");
    await expect(canvasRow(page, "users", "login")).toHaveCount(1);
  });

  test("CO-02.2 the nullable toggle shows ? after the type on the canvas", async ({ page }) => {
    await openBlog(page);
    await openTable(page, "users");
    const type = canvasRow(page, "users", "email").getByTestId("column-type");
    await expect(type).toHaveText("varchar(255)");
    await columnRow(page, "users", "email")
      .getByRole("button", { name: "email can be null" })
      .click();
    await expect(type).toHaveText("varchar(255)?");
    expect((await savedColumn(page, "users", "email"))?.nullable).toBe(true);
  });

  test("CO-02.3 Primary key and Unique are column flags; Index is a one-column index entry", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "posts");
    const chooseKey = async (current: string, wanted: string) => {
      await columnRow(page, "posts", "user_id")
        .getByRole("button", { name: `Key type of user_id: ${current}` })
        .click();
      await page.getByRole("menuitemradio", { name: wanted }).click();
      await expect(
        columnRow(page, "posts", "user_id").getByRole("button", {
          name: `Key type of user_id: ${wanted}`,
        }),
      ).toBeVisible();
    };
    const savedPosts = async () =>
      (await savedDiagram(page)).schema.tables.find((table) => table.name === "posts")!;
    const flagsOf = (posts: SavedDiagram["schema"]["tables"][number], columnName: string) => {
      const column = posts.columns.find((candidate) => candidate.name === columnName)!;
      return [column.primary_key, column.unique];
    };

    // The blog's posts.user_id starts with a plain index of its own.
    await chooseKey("Index", "No key");
    expect((await savedPosts()).indexes).toEqual([]);

    await chooseKey("No key", "Index");
    let posts = await savedPosts();
    const userId = posts.columns.find((column) => column.name === "user_id")!;
    expect(posts.indexes).toEqual([
      expect.objectContaining({
        kind: "index",
        parts: [expect.objectContaining({ column_id: userId.id })],
      }),
    ]);
    expect(flagsOf(posts, "user_id")).toEqual([false, false]);

    await chooseKey("Index", "Unique");
    posts = await savedPosts();
    expect(posts.indexes).toEqual([]);
    expect(flagsOf(posts, "user_id")).toEqual([false, true]);

    // A single-column primary key is a flag; it moves from id, and the column is not nullable.
    await chooseKey("Unique", "Primary key");
    posts = await savedPosts();
    expect(flagsOf(posts, "user_id")).toEqual([true, false]);
    expect(flagsOf(posts, "id")).toEqual([false, false]);
    expect(posts.columns.find((column) => column.name === "user_id")!.nullable).toBe(false);
  });

  test("CO-03.1 the picker lists only the dialect's types, filtered as you type, aliases included", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "users");
    const field = typeField(page, "email");
    await field.click();
    const options = page.getByRole("listbox", { name: "Column types" }).getByRole("option");
    await expect(options.filter({ hasText: /^jsonb/ })).toHaveCount(1);
    await field.fill("int8");
    await expect(options.first()).toContainText("bigint");
    await expect(options.first()).toContainText("int8");
    await field.press("Enter");
    await expect(field).toHaveValue("bigint");

    await page.goto("about:blank");
    await openBlog(page, "mysql");
    await openTable(page, "users");
    await typeField(page, "email").click();
    await expect(options.filter({ hasText: /^jsonb/ })).toHaveCount(0);
    await expect(options.filter({ hasText: /^mediumtext/ })).toHaveCount(1);
  });

  test("CO-03.2 params typed with the type are stored as params", async ({ page }) => {
    await openBlog(page);
    await openTable(page, "users");
    await setType(page, "email", "decimal(8,2)");
    await expect(canvasRow(page, "users", "email").getByTestId("column-type")).toHaveText(
      "decimal(8, 2)",
    );
    expect((await savedColumn(page, "users", "email"))?.type).toEqual({
      name: "decimal",
      params: [8, 2],
      array_dims: 0,
    });
  });

  test("CO-03.3 an unknown type name is kept as a custom type and flagged in Issues", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "users");
    await setType(page, "email", "citext");
    await expect(canvasRow(page, "users", "email").getByTestId("column-type")).toHaveText("citext");
    await expect(page.getByRole("complementary", { name: "Issues" })).toContainText(
      "users.email uses citext, which is not a PostgreSQL type; it is kept as a custom type",
    );
  });

  test("CO-04.1 Attributes in the ... menu opens the attributes row with only what the type and dialect take", async ({
    page,
  }) => {
    await openBlog(page, "mysql");
    await openTable(page, "users");
    let panel = await openAttributes(page, "users", "id");
    await expect(panel.getByRole("checkbox", { name: "Auto increment" })).toBeChecked();
    await expect(panel.getByRole("checkbox", { name: "Unsigned" })).toBeVisible();
    await expect(panel.getByRole("textbox", { name: "Default" })).toBeVisible();
    panel = await openAttributes(page, "users", "email");
    await expect(panel.getByRole("checkbox")).toHaveCount(0);
    await expect(columnRow(page, "users", "email").locator("[data-enum-values]")).toHaveCount(0);

    await page.goto("about:blank");
    await openBlog(page, "postgresql");
    await openTable(page, "users");
    panel = await openAttributes(page, "users", "id");
    await expect(panel.getByRole("checkbox", { name: "Auto increment" })).toBeVisible();
    await expect(panel.getByRole("checkbox", { name: "Unsigned" })).toHaveCount(0);
  });

  test("CO-05.1 a known function as the default is kept as a function", async ({ page }) => {
    await openBlog(page);
    await openTable(page, "users");
    await setType(page, "email", "timestamptz");
    const panel = await openAttributes(page, "users", "email");
    const field = panel.getByRole("textbox", { name: "Default" });
    await field.fill("now()");
    await field.press("Enter");
    expect((await savedColumn(page, "users", "email"))?.default).toEqual({
      kind: "expression",
      value: "now()",
    });
  });

  test("CO-05.2 a number on a numeric column is kept as a number; other text is a string", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "posts");
    const panel = await openAttributes(page, "posts", "user_id");
    const field = panel.getByRole("textbox", { name: "Default" });
    await field.fill("42");
    await field.press("Enter");
    expect((await savedColumn(page, "posts", "user_id"))?.default).toEqual({
      kind: "number",
      value: 42,
    });
    await field.fill("pending");
    await field.press("Enter");
    expect((await savedColumn(page, "posts", "user_id"))?.default).toEqual({
      kind: "string",
      value: "pending",
    });
  });

  test("CO-05.3 a value in single quotes is a string, even when it reads like a function", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "users");
    const panel = await openAttributes(page, "users", "email");
    const field = panel.getByRole("textbox", { name: "Default" });
    await field.fill("'now()'");
    await field.press("Enter");
    expect((await savedColumn(page, "users", "email"))?.default).toEqual({
      kind: "string",
      value: "now()",
    });
    await expect(field).toHaveValue("'now()'");
  });

  test("CO-06.1 auto increment is offered for MySQL integer types and saved on the column", async ({
    page,
  }) => {
    await openBlog(page, "mysql");
    await openTable(page, "posts");
    await setType(page, "user_id", "int");
    const panel = await openAttributes(page, "posts", "user_id");
    await panel.getByRole("checkbox", { name: "Auto increment" }).check();
    await expect(panel.getByRole("checkbox", { name: "Auto increment" })).toBeChecked();
    expect((await savedColumn(page, "posts", "user_id"))?.auto_increment).toBe(true);
  });

  test("CO-06.2 PostgreSQL integer columns offer the same auto increment flag", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "posts");
    await setType(page, "user_id", "integer");
    const panel = await openAttributes(page, "posts", "user_id");
    await panel.getByRole("checkbox", { name: "Auto increment" }).check();
    expect((await savedColumn(page, "posts", "user_id"))?.auto_increment).toBe(true);
  });

  test("CO-08.1 unsigned is offered only for MySQL integer, decimal and float types", async ({
    page,
  }) => {
    await openBlog(page, "mysql");
    await openTable(page, "posts");
    let panel = await openAttributes(page, "posts", "user_id");
    await panel.getByRole("checkbox", { name: "Unsigned" }).check();
    expect((await savedColumn(page, "posts", "user_id"))?.unsigned).toBe(true);
    // A decimal keeps it; a text type has none and clears it.
    await setType(page, "user_id", "decimal");
    panel = page.getByRole("group", { name: "Attributes of user_id" });
    await expect(panel.getByRole("checkbox", { name: "Unsigned" })).toBeChecked();
    await setType(page, "user_id", "text");
    panel = page.getByRole("group", { name: "Attributes of user_id" });
    await expect(panel.getByRole("checkbox", { name: "Unsigned" })).toHaveCount(0);
    await expect
      .poll(async () => (await savedColumn(page, "posts", "user_id"))?.unsigned)
      .toBe(false);
  });

  test("CO-09.1 an enum column takes a comma-separated list of values in its values row", async ({
    page,
  }) => {
    await openBlog(page, "mysql");
    await openTable(page, "users");
    await setType(page, "email", "enum");
    const valueField = page.getByRole("textbox", { name: "Add a value to email" });
    await valueField.fill("draft, published, archived");
    await valueField.press("Enter");
    await expect(
      page.getByRole("list", { name: "Values of email" }).locator("[data-enum-chip]"),
    ).toHaveText(["draft", "published", "archived"]);
    expect((await savedColumn(page, "users", "email"))?.type).toEqual({
      name: "enum",
      params: [],
      array_dims: 0,
      values: ["draft", "published", "archived"],
    });
    await expect(canvasRow(page, "users", "email").getByTestId("column-type")).toHaveText(
      "enum('draft','published','archived')",
    );
  });

  test("CO-10.1 a MySQL SET column takes a comma-separated list of values", async ({ page }) => {
    await openBlog(page, "mysql");
    await openTable(page, "users");
    await setType(page, "email", "set");
    const valueField = page.getByRole("textbox", { name: "Add a value to email" });
    await valueField.fill("red,green");
    await valueField.press("Enter");
    await expect(
      page.getByRole("list", { name: "Values of email" }).locator("[data-enum-chip]"),
    ).toHaveText(["red", "green"]);
    expect((await savedColumn(page, "users", "email"))?.type.values).toEqual(["red", "green"]);
  });

  test("CO-11.1 PostgreSQL array types are stored as array_dims and shown with their brackets", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "users");
    await setType(page, "email", "text[]");
    await expect(canvasRow(page, "users", "email").getByTestId("column-type")).toHaveText("text[]");
    await setType(page, "id", "int[][]");
    await expect(typeField(page, "id")).toHaveValue("integer[][]");
    expect((await savedColumn(page, "users", "email"))?.type).toEqual({
      name: "text",
      params: [],
      array_dims: 1,
    });
  });

  test("CO-12.1 a column comment shows a comment icon on the canvas row with its text on hover", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "users");
    const icon = canvasRow(page, "users", "email").locator("[data-column-comment-icon]");
    await expect(icon).toHaveCount(0);
    await columnRow(page, "users", "email")
      .getByRole("button", { name: "More actions for column email" })
      .click();
    await page.getByRole("menuitem", { name: "Add comment" }).click();
    const comment = page.getByRole("textbox", { name: "Comment on email" });
    await expect(comment).toBeFocused();
    await comment.fill("Where we write");
    await comment.press("Enter");
    await icon.hover();
    await expect(
      canvasRow(page, "users", "email").locator('[data-slot="tooltip-content"]'),
    ).toHaveText("Where we write");
    await expect(icon).toHaveAccessibleDescription("Where we write");
    // The Tables list shows the same text on its focusable comment button.
    await expect(
      columnRow(page, "users", "email").getByRole("button", {
        name: "Edit the comment on email",
      }),
    ).toHaveAttribute("title", "Where we write");
  });

  test("CO-12.3 Show comments draws every comment under its row and header, lines follow the taller tables, and the choice is remembered", async ({
    page,
  }) => {
    await openBlog(page);
    await page.getByRole("tab", { name: "Inspector" }).click();
    await tableNode(page, "users").locator(".table-header").click();
    const tableComment = page.getByRole("textbox", { name: "Comment" });
    await tableComment.fill("People who sign in");
    await tableComment.blur();
    await page.getByRole("tab", { name: "Tables" }).click();
    await columnRow(page, "users", "id")
      .getByRole("button", { name: "More actions for column id" })
      .click();
    await page.getByRole("menuitem", { name: "Add comment" }).click();
    const comment = page.getByRole("textbox", { name: "Comment on id" });
    await expect(comment).toBeFocused();
    await comment.fill("Counts up");
    await comment.press("Enter");

    const users = tableNode(page, "users");
    const heightBefore = (await users.boundingBox())!.height;
    // The Show comments button in the control bar, as in the design preview.
    await page
      .getByRole("toolbar", { name: "Canvas controls" })
      .getByRole("button", { name: "Show comments" })
      .click();
    await expect(users.locator("[data-table-comment]")).toHaveText("People who sign in");
    await expect(users.locator("[data-column-comment-line]")).toHaveText(["Counts up"]);
    await expect
      .poll(async () => (await users.boundingBox())!.height)
      .toBeGreaterThan(heightBefore + 30);

    // The line from posts.user_id still ends at the middle of the users.id row, which moved
    // down under the table comment.
    const idRow = (await canvasRow(page, "users", "id").locator("> div").first().boundingBox())!;
    const lineEnds = async () =>
      page.locator(".relationship-line").evaluate((path: SVGPathElement) => {
        const matrix = path.getScreenCTM()!;
        return [0, path.getTotalLength()].map(
          (length) =>
            new DOMPoint(
              path.getPointAtLength(length).x,
              path.getPointAtLength(length).y,
            ).matrixTransform(matrix).y,
        );
      });
    const idMiddle = idRow.y + idRow.height / 2;
    await expect
      .poll(async () => Math.min(...(await lineEnds()).map((y) => Math.abs(y - idMiddle))))
      .toBeLessThan(2);

    await saveInBrowser(page);
    await expect(page.getByTestId("saved-state")).toHaveText("saved now · in this browser");
    await page.reload();
    await waitForCanvas(page);
    await expect(tableNode(page, "users").locator("[data-column-comment-line]")).toHaveText([
      "Counts up",
    ]);
    await chooseMenuItem(page, "View", "Hide comments");
    await expect(tableNode(page, "users").locator("[data-column-comment-line]")).toHaveCount(0);
    await expect
      .poll(async () => (await tableNode(page, "users").boundingBox())!.height)
      .toBeCloseTo(heightBefore, 0);
  });

  test("CO-13.1 dragging a column's grip reorders it, and the order is saved", async ({ page }) => {
    await openBlog(page);
    await openTable(page, "users");
    const emailRow = columnRow(page, "users", "email");
    await emailRow.hover();
    const grip = emailRow.getByRole("button", { name: /^Reorder email/ });
    const gripBox = (await grip.boundingBox())!;
    const idBox = (await columnRow(page, "users", "id").boundingBox())!;
    await page.mouse.move(gripBox.x + gripBox.width / 2, gripBox.y + gripBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(gripBox.x + gripBox.width / 2, idBox.y + 2, { steps: 8 });
    await expect(page.locator("[data-column-drop-indicator]")).toBeVisible();
    await page.mouse.up();
    await expect(tableNode(page, "users").locator("[data-column-row]")).toHaveText([/email/, /id/]);
    const saved = await savedDiagram(page);
    expect(
      saved.schema.tables
        .find((table) => table.name === "users")!
        .columns.map((column) => column.name),
    ).toEqual(["email", "id"]);
  });

  /** The blog with posts' columns as title, id, user_id, open; users lists above posts. */
  async function openBlogWithTitleFirst(page: Page) {
    const blog = JSON.parse(blogFileText);
    const posts = blog.schema.tables.find((table: { name: string }) => table.name === "posts");
    posts.columns.unshift({
      ...posts.columns[0],
      id: "01a2291d-7571-7139-b877-57b368dd6299",
      name: "title",
      primary_key: false,
      type: { name: "text", params: [], array_dims: 0 },
    });
    await openDiagramFile(page, { id: blog.id, text: JSON.stringify(blog) }, "blog");
    await openTable(page, "posts");
  }

  const overlaps = (
    first: { x: number; y: number; width: number; height: number },
    second: { x: number; y: number; width: number; height: number },
  ) =>
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height;

  test("CO-13.3 a dragged column stays inside its list while the other rows move aside with no gap; the drop is one undo step", async ({
    page,
  }) => {
    await openBlogWithTitleFirst(page);
    const titleRow = columnRow(page, "posts", "title");
    const idRow = columnRow(page, "posts", "id");
    const userIdRow = columnRow(page, "posts", "user_id");
    const titleBefore = (await titleRow.boundingBox())!;
    const idBefore = (await idRow.boundingBox())!;
    const userIdBefore = (await userIdRow.boundingBox())!;
    const listBox = (await columnList(page, "posts").boundingBox())!;
    await idRow.hover();
    const grip = (await idRow.getByRole("button", { name: /^Reorder id/ }).boundingBox())!;
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    // Far above the list, over the users table's row in the list.
    await page.mouse.move(grip.x + grip.width / 2, grip.y - 260, { steps: 12 });
    await page.waitForTimeout(250);
    const dragged = (await idRow.boundingBox())!;
    expect(dragged.y).toBeGreaterThanOrEqual(listBox.y - 1);
    expect(dragged.y + dragged.height).toBeLessThanOrEqual(listBox.y + listBox.height + 1);
    const neighbours = [
      page.locator("[data-table-item]", { hasText: "users" }),
      page.getByRole("button", { name: "Add column" }),
    ];
    for (const neighbour of neighbours) {
      expect(overlaps(dragged, (await neighbour.boundingBox())!)).toBe(false);
    }
    // title moved down into id's place; the open slot is at the top, where id will land.
    const titleNow = (await titleRow.boundingBox())!;
    expect(titleNow.y).toBeCloseTo(idBefore.y, 0);
    const slot = (await page.locator("[data-column-drop-indicator]").boundingBox())!;
    expect(slot.y).toBeCloseTo(titleBefore.y, 0);
    // No gap is left where id was: title fills it, and user_id has not moved.
    expect(titleNow.y + titleNow.height).toBeCloseTo(idBefore.y + idBefore.height, 0);
    expect((await userIdRow.boundingBox())!.y).toBeCloseTo(userIdBefore.y, 0);
    await page.mouse.up();
    const canvasRows = tableNode(page, "posts").locator("[data-column-row]");
    await expect(canvasRows).toHaveText([/id/, /title/, /user_id/]);
    await page
      .getByRole("toolbar", { name: "Canvas controls" })
      .getByRole("button", { name: "Undo" })
      .click();
    await expect(canvasRows).toHaveText([/title/, /id/, /user_id/]);
    await expect(
      page.getByRole("toolbar", { name: "Canvas controls" }).getByRole("button", { name: "Undo" }),
    ).toBeDisabled();
  });

  test("CO-13.3 Escape during a drag puts every row back and changes nothing", async ({ page }) => {
    await openBlogWithTitleFirst(page);
    const rows = ["title", "id", "user_id"].map((columnName) =>
      columnRow(page, "posts", columnName),
    );
    const before = await Promise.all(rows.map(async (row) => (await row.boundingBox())!.y));
    await rows[0]!.hover();
    const grip = (await rows[0]!.getByRole("button", { name: /^Reorder title/ }).boundingBox())!;
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2, grip.y + 300, { steps: 12 });
    await page.waitForTimeout(250);
    expect((await rows[1]!.boundingBox())!.y).toBeLessThan(before[1]! - 10);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await page.waitForTimeout(250);
    const after = await Promise.all(rows.map(async (row) => (await row.boundingBox())!.y));
    after.forEach((top, position) => expect(top).toBeCloseTo(before[position]!, 0));
    await expect(page.locator("[data-column-drop-indicator]")).toHaveCount(0);
    await expect(tableNode(page, "posts").locator("[data-column-row]")).toHaveText([
      /title/,
      /id/,
      /user_id/,
    ]);
    await expect(
      page.getByRole("toolbar", { name: "Canvas controls" }).getByRole("button", { name: "Undo" }),
    ).toBeDisabled();
  });

  test("CO-13.2 Alt+arrow keys and Move up and Move down move a column one place", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "users");
    const rows = tableNode(page, "users").locator("[data-column-row]");
    const idName = page.getByRole("textbox", { name: "Name of column id" });
    await idName.focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect(rows).toHaveText([/email/, /id/]);
    await expect(idName).toBeFocused();
    await expect(page.getByText("id moved to position 2 of 2 in users")).toBeAttached();
    await columnRow(page, "users", "id")
      .getByRole("button", { name: "More actions for column id" })
      .click();
    await page.getByRole("menuitem", { name: "Move up" }).click();
    await expect(rows).toHaveText([/id/, /email/]);
  });

  test("CO-14.1 deleting a column removes its relationships", async ({ page }) => {
    await openBlog(page);
    await openTable(page, "posts");
    await expect(page.locator(".svelte-flow__edge")).toHaveCount(1);
    await columnRow(page, "posts", "user_id")
      .getByRole("button", { name: "More actions for column user_id" })
      .click();
    await page.getByRole("menuitem", { name: "Delete column" }).click();
    await expect(tableNode(page, "posts").locator("[data-column-row]")).toHaveCount(1);
    await expect(page.locator(".svelte-flow__edge")).toHaveCount(0);
    await expect(statusBar(page)).toContainText("0 relationships");
  });

  test("CO-14.2 undo restores the deleted column and its relationship", async ({ page }) => {
    await openBlog(page);
    await openTable(page, "posts");
    await columnRow(page, "posts", "user_id")
      .getByRole("button", { name: "More actions for column user_id" })
      .click();
    await page.getByRole("menuitem", { name: "Delete column" }).click();
    await expect(page.locator(".svelte-flow__edge")).toHaveCount(0);
    await page
      .getByRole("toolbar", { name: "Canvas controls" })
      .getByRole("button", { name: "Undo" })
      .click();
    await expect(tableNode(page, "posts").locator("[data-column-row]")).toHaveText([
      /id/,
      /user_id/,
    ]);
    await expect(page.locator(".svelte-flow__edge")).toHaveCount(1);
    await expect(statusBar(page)).toContainText("1 relationships");
  });

  test("CO-15.1 changing to a type that does not take an attribute clears it", async ({ page }) => {
    await openBlog(page, "mysql");
    await openTable(page, "users");
    const panel = await openAttributes(page, "users", "id");
    await panel.getByRole("checkbox", { name: "Unsigned" }).check();
    await expect(panel.getByRole("checkbox", { name: "Auto increment" })).toBeChecked();
    await setType(page, "id", "varchar");
    await expect(panel.getByRole("checkbox")).toHaveCount(0);
    const id = await savedColumn(page, "users", "id");
    expect([id?.auto_increment, id?.unsigned]).toEqual([false, false]);
    await setType(page, "id", "bigint");
    await expect(panel.getByRole("checkbox", { name: "Auto increment" })).not.toBeChecked();
  });

  test("CO-17.1 selecting a column in the Tables list highlights its canvas row, and the other way round", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "users");
    await page.getByRole("textbox", { name: "Name of column email" }).focus();
    // The selected column's row has the blue outline (a selected table's line ends are only
    // tinted, as in the design preview).
    await expect(canvasRow(page, "users", "email")).toHaveClass(/outline-blueprint/);
    await expect(canvasRow(page, "users", "id")).not.toHaveClass(/outline-blueprint/);
    await canvasRow(page, "posts", "user_id").click();
    await expect(columnRow(page, "posts", "user_id")).toHaveAttribute("data-selected", "");
    await expect(canvasRow(page, "users", "email")).not.toHaveClass(/outline-blueprint/);
  });

  test("CO-18.1 varchar and char typed without a length get 255 and 1", async ({ page }) => {
    await openBlog(page, "mysql");
    await openTable(page, "users");
    await setType(page, "email", "varchar");
    await expect(typeField(page, "email")).toHaveValue("varchar(255)");
    await setType(page, "email", "char");
    await expect(typeField(page, "email")).toHaveValue("char(1)");
    await setType(page, "email", "char(36)");
    await expect(typeField(page, "email")).toHaveValue("char(36)");
  });

  test("CO-18.2 a new column takes the diagram's default column type", async ({ page }) => {
    await openBlog(page);
    await openTable(page, "users");
    await columnList(page, "users")
      .locator("..")
      .getByRole("button", { name: "Add column" })
      .click();
    await expect(typeField(page, "column_3")).toHaveValue("bigint");
    await expect(canvasRow(page, "users", "column_3").getByTestId("column-type")).toHaveText(
      "bigint",
    );
  });

  test("CO-19.1 select all, cut, paste and undo in a text field act on the text only", async ({
    page,
  }) => {
    await openBlog(page);
    await openTable(page, "users");
    const name = page.getByRole("textbox", { name: "Name of column email" });
    await name.click();
    await page.keyboard.press("ControlOrMeta+a");
    await expect(tableNode(page, "posts")).not.toHaveClass(/selected/);
    await page.keyboard.press("ControlOrMeta+x");
    await expect(name).toHaveValue("");
    await page.keyboard.press("ControlOrMeta+v");
    await expect(name).toHaveValue("email");
    await page.keyboard.type("_address");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("ControlOrMeta+z");
    // The diagram is untouched: no column was renamed or deleted, no table removed.
    await expect(tableNode(page, "users")).toBeVisible();
    await expect(statusBar(page)).toContainText("4 columns");
    await expect(page.getByTestId("saved-state")).not.toContainText("unsaved changes");
  });
});
