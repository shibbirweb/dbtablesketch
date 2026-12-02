// Tables on the real canvas, through the core (01-canvas-editor.md, TB): adding, defaults,
// renaming, colors, comments, duplicating, deleting, the Tables list, resizing and names.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import {
  canvasViewport,
  chooseMenuItem,
  nodePosition,
  nodeWidth,
  tableNode,
  waitForCanvas,
} from "./canvas-diagrams";
import { openBlogFromTheList, withoutFileSystemAccess } from "./diagram-files";

async function openBlog(page: Page) {
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await waitForCanvas(page);
}

/** An empty spot on the canvas below the blog's two tables. */
async function emptySpot(page: Page) {
  const box = (await page.getByTestId("diagram-canvas").boundingBox())!;
  return { x: box.x + 80, y: box.y + box.height - 160 };
}

/**
 * Adds a table with T, in the middle of the view (TB-01.1); its name field in the Tables list
 * then has focus. The spot is not used: it was where a click placed the table.
 */
async function addTableAt(page: Page, _spot?: { x: number; y: number }) {
  await page.locator("body").press("t");
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeFocused();
}

async function savedDiagram(page: Page) {
  const downloading = page.waitForEvent("download");
  await chooseMenuItem(page, "File", "Save to file");
  return JSON.parse(readFileSync(await (await downloading).path(), "utf8")) as {
    schema: {
      tables: { id: string; name: string; color: string | null; comment: string }[];
      relationships: unknown[];
    };
    layout: { tables: Record<string, { width: number }> };
  };
}

const tablesList = (page: Page) => page.getByRole("list", { name: "Tables" });
const statusBar = (page: Page) => page.getByTestId("status-bar");
const inspector = (page: Page) => page.getByRole("region", { name: "Table settings" });

async function openInspector(page: Page, tableName: string) {
  await tableNode(page, tableName).locator(".table-header").click();
  await page.getByRole("tab", { name: "Inspector" }).click();
}

test.describe("tables", () => {
  test("TB-01.1 pressing T or Table in the toolbar adds a table in the middle of the view", async ({
    page,
  }) => {
    await openBlog(page);
    await addTableAt(page);
    const added = tableNode(page, "table_1");
    await expect(added).toBeVisible();
    const canvas = (await page.getByTestId("diagram-canvas").boundingBox())!;
    const box = (await added.boundingBox())!;
    // Its top left 120 and 60 units up and left of the middle, snapped to the 12 px grid.
    const zoom = (await canvasViewport(page)).zoom;
    expect(Math.abs(box.x - (canvas.x + canvas.width / 2 - 120 * zoom))).toBeLessThan(
      12 * zoom + 1,
    );
    expect(Math.abs(box.y - (canvas.y + canvas.height / 2 - 60 * zoom))).toBeLessThan(
      12 * zoom + 1,
    );
    await expect(statusBar(page)).toContainText("3 tables");
    await page.keyboard.press("Escape");
    await page
      .getByRole("toolbar", { name: "Canvas tools" })
      .getByRole("button", { name: "Table" })
      .click();
    await expect(statusBar(page)).toContainText("4 tables");
  });

  test("TB-01.2 the new table is selected and listed in the Tables panel", async ({ page }) => {
    await openBlog(page);
    await addTableAt(page, await emptySpot(page));
    await expect(tableNode(page, "table_1")).toHaveClass(/selected/);
    await expect(tablesList(page).locator("[data-table-item]")).toHaveCount(3);
    await expect(tablesList(page).locator('[aria-current="true"]')).toHaveCount(1);
  });

  test("TB-02.1 a new table gets a unique table_N name and an id primary key of the default column type", async ({
    page,
  }) => {
    await openBlog(page);
    const spot = await emptySpot(page);
    await addTableAt(page, spot);
    await page.keyboard.press("Escape");
    await addTableAt(page, { x: spot.x + 300, y: spot.y });
    await page.keyboard.press("Escape");
    await expect(tableNode(page, "table_1")).toBeVisible();
    const second = tableNode(page, "table_2");
    await expect(second).toBeVisible();
    const rows = second.locator("[data-column-row]");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("id");
    await expect(rows.first().getByTestId("column-type")).toHaveText("bigint");
    await expect(rows.first().locator(".text-key")).toHaveCount(1);
  });

  test("TB-02.2 focus moves to the new table's name with the name selected", async ({ page }) => {
    await openBlog(page);
    await addTableAt(page, await emptySpot(page));
    const nameField = page.getByRole("textbox", { name: "Name", exact: true });
    await expect(nameField).toBeFocused();
    await expect(nameField).toHaveValue("table_1");
    expect(
      await nameField.evaluate((input: HTMLInputElement) => [
        input.selectionStart,
        input.selectionEnd,
      ]),
    ).toEqual([0, 7]);
    await page.keyboard.type("orders");
    await page.keyboard.press("Enter");
    await expect(tableNode(page, "orders")).toBeVisible();
  });

  test("TB-03.1 a table is renamed from the inspector and the pencil in the Tables list", async ({
    page,
  }) => {
    await openBlog(page);
    await openInspector(page, "users");
    const nameField = inspector(page).getByRole("textbox", { name: "Name" });
    await nameField.fill("members");
    await nameField.press("Enter");
    await expect(tableNode(page, "members")).toBeVisible();

    await page.getByRole("tab", { name: "Tables" }).click();
    await page.getByRole("button", { name: "Rename members" }).click();
    await page.keyboard.type("accounts");
    await page.keyboard.press("Enter");
    await expect(tableNode(page, "accounts")).toBeVisible();
    await expect(tablesList(page)).toContainText("accounts");
  });

  test("TB-03.2 renaming to a name another table has shows an error and keeps the old name", async ({
    page,
  }) => {
    await openBlog(page);
    await openInspector(page, "users");
    const nameField = inspector(page).getByRole("textbox", { name: "Name" });
    await nameField.fill("Posts");
    await nameField.press("Enter");
    await expect(page.getByText("A table named Posts already exists")).toBeVisible();
    await expect(nameField).toHaveValue("users");
    await expect(tableNode(page, "users")).toBeVisible();
    await expect(page.getByTestId("saved-state")).not.toContainText("unsaved changes");
  });

  test("TB-04.1 the inspector offers 12 colors; the chosen color shows on the header and is saved", async ({
    page,
  }) => {
    await openBlog(page);
    await openInspector(page, "users");
    const colors = inspector(page).getByRole("group", { name: "Color" }).getByRole("radio");
    await expect(colors).toHaveCount(12);
    await inspector(page)
      .locator("label", { has: page.getByRole("radio", { name: "Violet" }) })
      .click();
    await expect(inspector(page).getByRole("radio", { name: "Violet" })).toBeChecked();
    const stripe = tableNode(page, "users").locator(".table-header");
    await expect(stripe).toHaveCSS("border-top-color", "rgb(124, 58, 237)");
    const saved = await savedDiagram(page);
    expect(saved.schema.tables.find((table) => table.name === "users")?.color).toBe("#7c3aed");
  });

  test("TB-04.3 new tables take the next of the 12 colors in turn, never grey", async ({
    page,
  }) => {
    await openBlog(page);
    const spot = await emptySpot(page);
    await addTableAt(page, spot);
    await page.keyboard.press("Escape");
    await addTableAt(page, { x: spot.x + 300, y: spot.y });
    // The blog's tables have no color: the first new one is blue, the next sky.
    await expect(tableNode(page, "table_1").locator(".table-header")).toHaveCSS(
      "border-top-color",
      "rgb(37, 99, 235)",
    );
    await expect(tableNode(page, "table_2").locator(".table-header")).toHaveCSS(
      "border-top-color",
      "rgb(2, 132, 199)",
    );
    const saved = await savedDiagram(page);
    expect(
      ["table_1", "table_2"].map(
        (tableName) => saved.schema.tables.find((table) => table.name === tableName)?.color,
      ),
    ).toEqual(["#2563eb", "#0284c7"]);
  });

  test("TB-05.1 a comment is added, edited and removed in the inspector, with a comment icon on the header", async ({
    page,
  }) => {
    await openBlog(page);
    await openInspector(page, "users");
    const header = tableNode(page, "users").locator(".table-header");
    const commentIcon = header.locator("svg.lucide-message-square");
    await expect(commentIcon).toHaveCount(0);
    const comment = inspector(page).getByRole("textbox", { name: "Comment" });
    await comment.fill("People who sign in");
    await comment.blur();
    // The icon's tooltip is the comment, as in the design preview.
    await expect(header.getByTitle("People who sign in")).toHaveCount(1);
    await comment.fill("People who can sign in");
    await comment.blur();
    expect(
      (await savedDiagram(page)).schema.tables.find((table) => table.name === "users")?.comment,
    ).toBe("People who can sign in");
    await comment.fill("");
    await comment.blur();
    await expect(commentIcon).toHaveCount(0);
  });

  test("TB-06.1 Duplicate copies a table beside the original with a unique name", async ({
    page,
  }) => {
    await openBlog(page);
    await tableNode(page, "posts").locator(".table-header").click();
    await page.keyboard.press("ControlOrMeta+d");
    const copy = tableNode(page, "posts_copy");
    await expect(copy).toBeVisible();
    await expect(copy).toHaveClass(/selected/);
    await expect(copy.locator("[data-column-row]")).toHaveText([/id/, /user_id/]);
    const original = (await tableNode(page, "posts").boundingBox())!;
    const copied = (await copy.boundingBox())!;
    expect(copied.x).toBeGreaterThan(original.x);
    expect(copied.y).toBeGreaterThan(original.y);
    await expect(statusBar(page)).toContainText("3 tables");
  });

  test("TB-06.2 duplicating a single table copies none of its relationships", async ({ page }) => {
    await openBlog(page);
    await tableNode(page, "posts").locator(".table-header").click();
    await page.keyboard.press("ControlOrMeta+d");
    await expect(tableNode(page, "posts_copy")).toBeVisible();
    await expect(statusBar(page)).toContainText("1 relationships");
    await expect(page.locator(".svelte-flow__edge")).toHaveCount(1);
    expect((await savedDiagram(page)).schema.relationships).toHaveLength(1);
  });

  test("TB-07.1 deleting a table removes it with its relationships as one undo step", async ({
    page,
  }) => {
    await openBlog(page);
    await tableNode(page, "users").locator(".table-header").click();
    await page.keyboard.press("Delete");
    await expect(tableNode(page, "users")).toHaveCount(0);
    await expect(statusBar(page)).toContainText("1 tables");
    await expect(statusBar(page)).toContainText("2 columns");
    await expect(statusBar(page)).toContainText("0 relationships");
    await expect(page.locator(".svelte-flow__edge")).toHaveCount(0);
    // One undo step takes the whole delete back.
    await page.keyboard.press("ControlOrMeta+z");
    await expect(statusBar(page)).toContainText("2 tables");
  });

  test("TB-07.2 undo restores the deleted table with its columns and relationships", async ({
    page,
  }) => {
    await openBlog(page);
    await tableNode(page, "users").locator(".table-header").click();
    await page.keyboard.press("Delete");
    await expect(tableNode(page, "users")).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(tableNode(page, "users")).toBeVisible();
    await expect(tableNode(page, "users").locator("[data-column-row]")).toHaveText([/id/, /email/]);
    await expect(statusBar(page)).toContainText("4 columns");
    await expect(statusBar(page)).toContainText("1 relationships");
    await expect(page.locator(".svelte-flow__edge")).toHaveCount(1);
  });

  test("TB-10.1 a table in the Tables panel expands to show its columns and collapses again, remembered per diagram", async ({
    page,
  }) => {
    await openBlog(page);
    const posts = tablesList(page).locator("[data-table-item]", { hasText: "posts" });
    await posts.getByRole("button", { name: /^posts/ }).click();
    await expect(
      posts
        .getByRole("list", { name: "Columns of posts" })
        .getByRole("textbox", { name: "Name of column user_id" }),
    ).toBeVisible();
    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.getByTestId("saved-state")).toHaveText("saved now");
    await page.reload();
    await waitForCanvas(page);
    await expect(posts.getByRole("list", { name: "Columns of posts" })).toBeVisible();
    await posts.getByRole("button", { name: "posts", exact: true }).click();
    await expect(posts.getByRole("list", { name: "Columns of posts" })).toHaveCount(0);
    await page.reload();
    await waitForCanvas(page);
    await expect(posts.getByRole("list", { name: "Columns of posts" })).toHaveCount(0);
  });

  test("TB-11.1 dragging a selected table's corner mark changes its width, saved in the layout and restored on reload", async ({
    page,
  }) => {
    await openBlog(page);
    const users = tableNode(page, "users");
    await users.locator(".table-header").click();
    const corner = users.locator('[data-table-resize-corner="right"]').last();
    const cornerBox = (await corner.boundingBox())!;
    await page.mouse.move(cornerBox.x + 4, cornerBox.y + 4);
    await page.mouse.down();
    await page.mouse.move(cornerBox.x + 104, cornerBox.y + 4, { steps: 6 });
    await page.mouse.up();
    await expect.poll(() => nodeWidth(users)).toBeGreaterThan(300);
    const width = await nodeWidth(users);
    const saved = await savedDiagram(page);
    const usersId = saved.schema.tables.find((table) => table.name === "users")!.id;
    expect(saved.layout.tables[usersId]?.width).toBe(width);
    await page.keyboard.press("ControlOrMeta+s");
    await expect(page.getByTestId("saved-state")).toHaveText("saved now");
    await page.reload();
    await waitForCanvas(page);
    expect(await nodeWidth(tableNode(page, "users"))).toBe(width);
  });

  test("TB-11.3 the header's side edges and the corner marks resize from their side, snapped, as one undo step; a row's edge does not", async ({
    page,
  }) => {
    await openBlog(page);
    const users = tableNode(page, "users");
    const header = users.locator(".table-header");
    // Unselected, the table has no resize handles.
    await expect(users.locator("[data-table-resize-edge]")).toHaveCount(0);
    await header.click();
    await expect(users.locator("[data-table-resize-edge]")).toHaveCount(2);
    await expect(users.locator("[data-table-resize-corner]")).toHaveCount(4);
    await expect(users.locator('[data-table-resize-edge="right"]')).toHaveCSS(
      "cursor",
      "ew-resize",
    );
    const widthBefore = await nodeWidth(users);
    const positionBefore = await nodePosition(users);

    // A row's right edge holds the connection dot: dragging there changes no width.
    const box = (await users.locator("[data-table-node]").boundingBox())!;
    const lastRow = (await users.locator("[data-column-row]").last().boundingBox())!;
    await page.mouse.move(box.x + box.width, lastRow.y + lastRow.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width + 80, lastRow.y + lastRow.height / 2, { steps: 5 });
    await page.mouse.up();
    expect(await nodeWidth(users)).toBe(widthBefore);

    // The header's right edge: the right side follows, snapped to the grid.
    const edge = (await users.locator('[data-table-resize-edge="right"]').boundingBox())!;
    await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2);
    await page.mouse.down();
    await page.mouse.move(edge.x + edge.width / 2 + 61, edge.y + edge.height / 2, { steps: 5 });
    await page.mouse.up();
    await expect.poll(() => nodeWidth(users)).toBeGreaterThan(widthBefore + 40);
    const right = positionBefore.x + (await nodeWidth(users));
    expect(right % 12).toBe(0);

    // The top-left corner: the left side moves, the right side stays.
    const leftCorner = (await users
      .locator('[data-table-resize-corner="left"]')
      .first()
      .boundingBox())!;
    await page.mouse.move(leftCorner.x + 4, leftCorner.y + 4);
    await page.mouse.down();
    await page.mouse.move(leftCorner.x - 56, leftCorner.y + 4, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => (await nodePosition(users)).x).toBeLessThan(positionBefore.x);
    const afterLeft = await nodePosition(users);
    expect(afterLeft.x + (await nodeWidth(users))).toBe(right);

    // Each gesture is one undo step.
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(async () => (await nodePosition(users)).x).toBe(positionBefore.x);
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(() => nodeWidth(users)).toBe(widthBefore);
  });

  test("TB-11.4 a table never gets narrower than its name (at least 120), and double-clicking a corner fits the widest row", async ({
    page,
  }) => {
    await openBlog(page);
    const users = tableNode(page, "users");
    await users.locator(".table-header").click();
    const corner = (await users
      .locator('[data-table-resize-corner="right"]')
      .last()
      .boundingBox())!;
    await page.mouse.move(corner.x + 4, corner.y + 4);
    await page.mouse.down();
    await page.mouse.move(corner.x - 400, corner.y + 4, { steps: 8 });
    await page.mouse.up();
    await expect.poll(() => nodeWidth(users)).toBe(120);
    const name = users.getByTestId("table-name");
    expect(await name.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

    await users.locator('[data-table-resize-corner="right"]').last().dblclick();
    await expect.poll(() => nodeWidth(users)).toBeGreaterThan(120);
    // Every row's name and type now sit side by side without being cut.
    for (const row of await users.locator("[data-column-row]").all()) {
      const type = row.getByTestId("column-type");
      expect(await type.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
        true,
      );
    }
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(() => nodeWidth(users)).toBe(120);
  });

  test("TB-12.1 saving an empty table name gives the table a generated unique name", async ({
    page,
  }) => {
    await openBlog(page);
    await openInspector(page, "users");
    const nameField = inspector(page).getByRole("textbox", { name: "Name" });
    await nameField.fill("");
    await nameField.press("Enter");
    await expect(tableNode(page, "table_1")).toBeVisible();
    await expect(tableNode(page, "users")).toHaveCount(0);
  });
});
