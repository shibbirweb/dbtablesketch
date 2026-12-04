import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, test } from "@playwright/test";

import { basePath } from "../../playwright.config";

// The editor's design preview on sample data: the layout, panels, menus and theme choice. The
// acceptance tests for NV-01, NV-02, NV-05 and TH-01 come with the real editor in Phase 1.
test.describe("editor design preview", () => {
  test("a diagram on the list opens in the editor with its tables", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await page.getByRole("link", { name: /Online shop/ }).click();
    await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
    await expect(page.locator("[data-table-node]")).toHaveCount(17);
    await expect(
      page.getByRole("button", { name: "Table users, 5 columns, 2 relationships" }),
    ).toBeVisible();
  });

  test("clicking a table in the Tables list opens its columns for editing in place", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const tablesPanel = page.getByRole("tabpanel", { name: "Tables" });
    await tablesPanel.getByRole("button", { name: /^products/ }).click();
    await expect(page.locator('[data-table-node="products"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(
      tablesPanel.getByRole("textbox", { name: "Name of column category_id" }),
    ).toHaveValue("category_id");

    await page.getByRole("tab", { name: "Inspector" }).click();
    const inspector = page.getByRole("tabpanel", { name: "Inspector" });
    await expect(inspector.getByRole("heading", { name: "products" })).toBeVisible();
  });

  test("columns are typed in a row: Enter moves from name to type to the next new column", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const tablesPanel = page.getByRole("tabpanel", { name: "Tables" });
    await tablesPanel.getByRole("button", { name: /^categories/ }).click();
    await tablesPanel.getByRole("button", { name: "Add column" }).click();
    await page.keyboard.type("parent_id");
    await page.keyboard.press("Enter");
    await page.keyboard.type("uuid");
    await page.keyboard.press("Enter");
    await page.keyboard.type("position");
    await page.keyboard.press("Tab");

    const categories = page.locator('[data-table-node="categories"]');
    await expect(categories.locator("[data-column-row]")).toHaveCount(5);
    await expect(categories).toContainText("parent_id");
    await expect(categories).toContainText("position");

    // The new column looks like a foreign key to the same table: one click links it.
    await tablesPanel.getByRole("button", { name: "Link to categories.id?" }).click();
    await expect(page.locator('[data-table-node="categories"]')).toHaveAccessibleName(
      /Table categories, 5 columns, 2 relationships/,
    );

    await page.locator("body").press("Escape");
    await page.locator("body").press("Control+z");
    await expect(page.locator('[data-table-node="categories"]')).toHaveAccessibleName(
      /1 relationship$/,
    );
  });

  test("dragging from a column's dot to another column draws a relationship", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const reviews = page.locator('[data-table-node="reviews"]');
    await reviews.hover();
    const handle = reviews
      .locator('[data-column-row="reviews.user_id"] [data-connection-handle]')
      .first();
    const handleBox = await handle.boundingBox();
    const targetBox = await page.locator('[data-column-row="users.id"]').boundingBox();
    if (!handleBox || !targetBox) {
      throw new Error("The handle or the target row is not on screen");
    }
    await page.mouse.move(handleBox.x + 4, handleBox.y + 4);
    await page.mouse.down();
    await page.mouse.move(targetBox.x + 30, targetBox.y + 6, { steps: 10 });
    await page.mouse.up();
    await expect(page.locator('[data-table-node="users"]')).toHaveAccessibleName(
      /Table users, 5 columns, 3 relationships/,
    );
    await expect(
      page.getByText("reviews.user_id looks like a foreign key but has no relationship"),
    ).toHaveCount(0);
  });

  test("a selected relationship's line bends in any direction and resets", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const hitPath = page.locator("svg path.pointer-events-auto").nth(2);
    const pathBefore = await hitPath.getAttribute("d");
    const lineBox = await hitPath.boundingBox();
    if (!lineBox) {
      throw new Error("The relationship line is not on screen");
    }
    await hitPath.dispatchEvent("pointerdown", {
      pointerId: 1,
      button: 0,
      clientX: lineBox.x + lineBox.width / 2,
      clientY: lineBox.y + lineBox.height / 2,
    });
    await page.mouse.up();

    const grip = page.locator("span.cursor-move");
    const gripBox = await grip.boundingBox();
    if (!gripBox) {
      throw new Error("The line's grip did not show");
    }
    await page.mouse.move(gripBox.x + gripBox.width / 2, gripBox.y + gripBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(gripBox.x + 100, gripBox.y + 150, { steps: 8 });
    await page.mouse.up();
    await expect(hitPath).not.toHaveAttribute("d", pathBefore ?? "");
    const movedGripBox = await grip.boundingBox();
    expect(movedGripBox?.x ?? 0).toBeGreaterThan(gripBox.x + 60);
    expect(movedGripBox?.y ?? 0).toBeGreaterThan(gripBox.y + 100);

    await page.getByRole("button", { name: "Options", exact: true }).click();
    await page.getByRole("button", { name: "Reset line" }).click();
    await expect(hitPath).toHaveAttribute("d", pathBefore ?? "");
  });

  test("the relationship popup changes the kind, optional ends and on delete", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const hitPath = page.locator("svg path.pointer-events-auto").first();
    const lineBox = await hitPath.boundingBox();
    if (!lineBox) {
      throw new Error("The relationship line is not on screen");
    }
    await hitPath.dispatchEvent("pointerdown", {
      pointerId: 1,
      button: 0,
      clientX: lineBox.x + lineBox.width / 2,
      clientY: lineBox.y + lineBox.height / 2,
    });
    await page.mouse.up();

    const popup = page.getByRole("dialog", {
      name: "Relationship between users.id and orders.user_id",
    });
    await expect(popup.getByRole("radio", { name: "1:N" })).toHaveAttribute("aria-checked", "true");
    // Only the kind shows at first; Options opens the rest.
    await expect(popup.getByLabel("On delete")).toHaveCount(0);
    const optionsToggle = popup.getByRole("button", { name: "Options", exact: true });
    await optionsToggle.click();
    await expect(optionsToggle).toHaveAttribute("aria-expanded", "true");
    await expect(popup).toContainText("Many orders rows can point at the same users row.");

    await popup.getByRole("radio", { name: "1:1" }).click();
    const issues = page.getByRole("complementary", { name: "Issues" });
    await expect(issues.getByText("orders.user_id is one-to-one but not unique")).toBeVisible();
    await issues.getByRole("button", { name: "Make it unique" }).click();
    await expect(issues.getByText("orders.user_id is one-to-one but not unique")).toHaveCount(0);

    await popup.getByRole("button", { name: "required: orders.user_id" }).click();
    await expect(popup.getByRole("button", { name: "optional: orders.user_id" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await popup.getByLabel("On delete").selectOption("cascade");
    await expect(popup.getByLabel("On delete")).toHaveValue("cascade");

    await popup.getByRole("button", { name: "Delete" }).click();
    await expect(popup).toHaveCount(0);
    await expect(page.locator('[data-table-node="users"]')).toHaveAccessibleName(/1 relationship$/);
  });

  test("a linked column shows its relationship and opens it in the popup", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const tablesPanel = page.getByRole("tabpanel", { name: "Tables" });
    await tablesPanel.getByRole("button", { name: /^order_items/ }).click();
    const orderLink = tablesPanel.getByRole("button", { name: /Edit link: .*orders\.id/ });
    // The details are hidden until the table's link toggle shows them.
    await expect(orderLink).toHaveCount(0);
    const linkToggle = tablesPanel.getByRole("button", { name: /show relationship details/i });
    await linkToggle.click();
    await expect(linkToggle).toHaveAttribute("aria-pressed", "true");
    await expect(orderLink).toContainText("N:1");
    await expect(orderLink).toContainText("delete: cascade");

    await orderLink.click();
    const popup = page.getByRole("dialog", {
      name: "Relationship between orders.id and order_items.order_id",
    });
    await expect(popup).toBeVisible();
    await expect(popup.getByRole("radio", { name: "1:N" })).toBeFocused();
    await popup.getByRole("button", { name: "Options", exact: true }).click();
    await popup.getByLabel("On update").selectOption("restrict");
    await expect(orderLink).toContainText("update: restrict");

    // Closing the popup goes back to the table, still open in the list.
    await popup.getByRole("button", { name: "Close the relationship details" }).click();
    await expect(popup).toHaveCount(0);
    await expect(orderLink).toBeVisible();
  });

  test("a pinch (Ctrl + wheel) zooms smoothly around the pointer; a plain scroll pans", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const zoomLevel = page.locator("[data-zoom-level]");
    const products = page.locator('[data-table-node="products"]');
    const before = await products.boundingBox();
    if (!before) {
      throw new Error("The products table is not on screen");
    }
    const levelBefore = await zoomLevel.textContent();
    await page.mouse.move(before.x + 10, before.y + 10);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -20);
    await page.keyboard.up("Control");
    await expect(zoomLevel).not.toHaveText(levelBefore ?? "");
    const after = await products.boundingBox();
    // The point under the pointer stays put: the corner 10px away moves out by the zoom factor.
    const factor = (after?.width ?? 0) / before.width;
    expect(factor).toBeGreaterThan(1.1);
    expect(Math.abs((after?.x ?? 0) - (before.x + 10 - 10 * factor))).toBeLessThan(2);

    const levelAfterPinch = await zoomLevel.textContent();
    await page.mouse.wheel(0, 30);
    await expect(zoomLevel).toHaveText(levelAfterPinch ?? "");
  });

  test("an index's columns are picked in a dropdown, in order", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const tablesPanel = page.getByRole("tabpanel", { name: "Tables" });
    await tablesPanel.getByRole("button", { name: /^reviews/ }).click();
    const indexColumns = tablesPanel.getByRole("button", { name: /pick the index columns/ });
    await expect(indexColumns).toContainText("(product_id, user_id)");
    await indexColumns.click();
    await page.getByRole("menuitemcheckbox", { name: /rating/ }).click();
    await page.getByRole("menuitemcheckbox", { name: /product_id/ }).click();
    await page.keyboard.press("Escape");
    await expect(indexColumns).toContainText("(user_id, rating)");
  });

  test("a group moves anywhere, also above and left of where the diagram started", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const header = page.getByRole("button", { name: /^Group Accounts/ });
    const users = page.locator('[data-table-node="users"]');
    const headerBox = await header.boundingBox();
    const usersBefore = await users.boundingBox();
    if (!headerBox || !usersBefore) {
      throw new Error("The Accounts group is not on screen");
    }
    await page.mouse.move(headerBox.x + 40, headerBox.y + 8);
    await page.mouse.down();
    await page.mouse.move(headerBox.x - 60, headerBox.y - 160, { steps: 12 });
    await page.mouse.up();
    // The group followed the pointer (within the grid snap) and the view did not jump.
    const usersAfter = await users.boundingBox();
    expect(Math.abs(usersBefore.y - (usersAfter?.y ?? 0) - 168)).toBeLessThan(12);
    expect(Math.abs(usersBefore.x - (usersAfter?.x ?? 0) - 100)).toBeLessThan(12);
  });

  test("a column comment is written in the list and shown on the canvas when turned on", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const tablesPanel = page.getByRole("tabpanel", { name: "Tables" });
    await tablesPanel.getByRole("button", { name: /^orders/ }).click();
    await tablesPanel.getByRole("button", { name: "More actions for column user_id" }).click();
    await page.getByRole("menuitem", { name: "Add comment" }).click();
    const commentField = tablesPanel.getByRole("textbox", { name: "Comment on user_id" });
    await expect(commentField).toBeFocused();
    await page.keyboard.type("The customer who placed the order");
    await page.keyboard.press("Enter");
    await expect(
      tablesPanel.getByRole("button", { name: "Edit the comment on user_id" }),
    ).toBeVisible();

    const orders = page.locator('[data-table-node="orders"]');
    await expect(orders).not.toContainText("The customer who placed the order");
    const showComments = page.getByRole("button", { name: "Show comments on the canvas" });
    await showComments.click();
    await expect(showComments).toHaveAttribute("aria-pressed", "true");
    await expect(orders).toContainText("The customer who placed the order");

    // The row the relationship line meets moved down by the comment lines above it.
    const userIdRow = await page.locator('[data-column-row="orders.user_id"]').boundingBox();
    const statusRow = await page.locator('[data-column-row="orders.status"]').boundingBox();
    expect((statusRow?.y ?? 0) - (userIdRow?.y ?? 0)).toBeGreaterThan((userIdRow?.height ?? 0) + 5);
  });

  test("the comments button opens a comment field under every column; Enter moves down", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const tablesPanel = page.getByRole("tabpanel", { name: "Tables" });
    await tablesPanel.getByRole("button", { name: /^orders/ }).click();
    await tablesPanel
      .getByRole("button", { name: "Show a comment field under every column" })
      .click();
    await expect(tablesPanel.getByRole("textbox", { name: /^Comment on / })).toHaveCount(6);
    await expect(tablesPanel.getByRole("textbox", { name: "Comment on status" })).toHaveValue(
      "pending, paid, shipped or cancelled",
    );

    await tablesPanel.getByRole("textbox", { name: "Comment on id" }).click();
    await page.keyboard.type("Order number");
    await page.keyboard.press("Enter");
    await expect(tablesPanel.getByRole("textbox", { name: "Comment on user_id" })).toBeFocused();
    await expect(tablesPanel.getByRole("textbox", { name: "Comment on id" })).toHaveValue(
      "Order number",
    );
  });

  test("dragging empty canvas pans also when zoomed far out", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const canvas = await page.getByRole("region", { name: "Diagram canvas" }).boundingBox();
    if (!canvas) {
      throw new Error("The canvas is not on screen");
    }
    await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
    await page.keyboard.down("Control");
    for (let step = 0; step < 20; step += 1) {
      await page.mouse.wheel(0, 40);
    }
    await page.keyboard.up("Control");
    await expect(page.locator("[data-zoom-level]")).toContainText("10%");

    const users = page.locator('[data-table-node="users"]');
    const before = await users.boundingBox();
    const start = { x: canvas.x + canvas.width / 2, y: canvas.y + canvas.height - 120 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 150, start.y - 100, { steps: 8 });
    await page.mouse.up();
    const after = await users.boundingBox();
    expect(Math.round((after?.x ?? 0) - (before?.x ?? 0))).toBe(150);
    expect(Math.round((after?.y ?? 0) - (before?.y ?? 0))).toBe(-100);
  });

  test("a note resizes from its corner and its toolbar sets the color and text size", async ({
    page,
  }) => {
    // A window big enough that the note is not by the canvas edge, where a drag scrolls.
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto(`${basePath}/d/online-shop`);
    const note = page.locator('[data-note-node="note-review-key"]');
    await note.scrollIntoViewIfNeeded();
    await note.click({ position: { x: 20, y: 20 } });
    const before = await note.boundingBox();
    const corner = await page.locator('[data-note-resize="se"]').boundingBox();
    if (!before || !corner) {
      throw new Error("The note or its resize handle is not on screen");
    }
    await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
    await page.mouse.down();
    await page.mouse.move(corner.x - 40, corner.y - 30, { steps: 6 });
    await page.mouse.up();
    const after = await note.boundingBox();
    expect(after?.width ?? 0).toBeLessThan(before.width - 20);
    expect(after?.height ?? 0).toBeLessThan(before.height - 15);

    const toolbar = page.getByRole("toolbar", { name: "Note" });
    await expect(toolbar).toHaveCount(0);
    await page.getByRole("button", { name: "Note color, text size and delete" }).click();
    await toolbar.getByRole("radio", { name: "Teal" }).click();
    await toolbar
      .getByRole("radio", { name: /large$/ })
      .first()
      .click();
    await expect(toolbar.getByRole("radio", { name: "Teal" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(note).toHaveCSS("font-size", "20px");

    // The open toolbar leaves its toggle uncovered, so the toggle closes it again.
    await page.getByRole("button", { name: "Note color, text size and delete" }).click();
    await expect(toolbar).toHaveCount(0);
  });

  test("the type picker lists grouped types, finds aliases and keeps typed parameters", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const tablesPanel = page.getByRole("tabpanel", { name: "Tables" });
    await tablesPanel.getByRole("button", { name: /^orders/ }).click();
    const statusType = tablesPanel.getByRole("combobox", { name: "Type of column status" });
    await statusType.click();
    const typeList = page.getByRole("listbox", { name: "Column types" });
    await expect(typeList).toBeVisible();
    await expect(typeList).toContainText("Numbers");
    await expect(typeList).toContainText("Date and time");

    await statusType.fill("int8");
    await expect(page.getByRole("option").first()).toContainText("bigint");
    await statusType.press("Enter");
    await expect(statusType).toHaveValue("bigint");
    await expect(
      tablesPanel.getByRole("textbox", { name: "Name of column total_cents" }),
    ).toBeFocused();

    const noteType = tablesPanel.getByRole("combobox", { name: "Type of column note" });
    await noteType.fill("varchar(80)");
    await noteType.press("Enter");
    await expect(noteType).toHaveValue("varchar(80)");

    const totalType = tablesPanel.getByRole("combobox", { name: "Type of column total_cents" });
    await totalType.fill("my_money");
    await totalType.press("Enter");
    await expect(
      page.getByRole("complementary", { name: "Issues" }).getByText(/uses my_money/),
    ).toBeVisible();
  });

  test("dragging a column's grip reorders it on the list and the canvas; Escape cancels; undo restores", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const tablesPanel = page.getByRole("tabpanel", { name: "Tables" });
    await tablesPanel.getByRole("button", { name: /^orders/ }).click();
    const columnList = tablesPanel.getByRole("list", { name: "Columns of orders" });
    const columnNames = () =>
      columnList
        .locator("[data-column-name]")
        .evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).value));
    const canvasRowNames = () =>
      page
        .locator('[data-table-node="orders"] [data-column-row]')
        .evaluateAll((rows) => rows.map((row) => row.textContent?.trim().split(/\s+/)[0]));
    const originalOrder = ["id", "user_id", "status", "total_cents", "note", "placed_at"];
    expect(await columnNames()).toEqual(originalOrder);

    const grip = columnList.getByRole("button", { name: /^Reorder status/ });
    const noteRow = columnList.locator("[data-column-editor]").nth(4);
    const dragStatusBelowNote = async () => {
      await columnList.locator("[data-column-editor]").nth(2).hover();
      const gripBox = await grip.boundingBox();
      const noteBox = await noteRow.boundingBox();
      if (!gripBox || !noteBox) {
        throw new Error("The grip or the note row is not on screen");
      }
      await page.mouse.move(gripBox.x + gripBox.width / 2, gripBox.y + gripBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(gripBox.x + gripBox.width / 2, noteBox.y + noteBox.height - 4, {
        steps: 8,
      });
      await expect(columnList.locator("[data-column-drop-indicator]")).toBeVisible();
      await expect(columnList.locator("[data-dragging]")).toHaveCount(1);
    };

    // Escape puts it back.
    await dragStatusBelowNote();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect(columnList.locator("[data-column-drop-indicator]")).toHaveCount(0);
    expect(await columnNames()).toEqual(originalOrder);

    await dragStatusBelowNote();
    await page.mouse.up();
    const movedOrder = ["id", "user_id", "total_cents", "note", "status", "placed_at"];
    await expect.poll(columnNames).toEqual(movedOrder);
    await expect.poll(canvasRowNames).toEqual(movedOrder);

    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(columnNames).toEqual(originalOrder);
    await expect.poll(canvasRowNames).toEqual(originalOrder);
  });

  test("Alt+arrow keys and the column menu move a column one place, announced", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const tablesPanel = page.getByRole("tabpanel", { name: "Tables" });
    await tablesPanel.getByRole("button", { name: /^orders/ }).click();
    const columnList = tablesPanel.getByRole("list", { name: "Columns of orders" });
    const columnNames = () =>
      columnList
        .locator("[data-column-name]")
        .evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).value));

    const statusName = tablesPanel.getByRole("textbox", { name: "Name of column status" });
    await statusName.focus();
    await page.keyboard.press("Alt+ArrowUp");
    await expect
      .poll(columnNames)
      .toEqual(["id", "status", "user_id", "total_cents", "note", "placed_at"]);
    await expect(statusName).toBeFocused();
    await expect(page.locator("[aria-live=polite]").filter({ hasText: "moved" })).toHaveText(
      "status moved to position 2 of 6 in orders",
    );

    // In the type field too: Alt+arrow moves the column instead of stepping through the types.
    const statusType = tablesPanel.getByRole("combobox", { name: "Type of column status" });
    await statusType.focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect
      .poll(columnNames)
      .toEqual(["id", "user_id", "status", "total_cents", "note", "placed_at"]);
    await expect(statusType).toBeFocused();
    await expect(statusType).toHaveValue("varchar(32)");
    await statusType.press("Escape");

    await tablesPanel.getByRole("button", { name: "More actions for column status" }).click();
    const moveDown = page.getByRole("menuitem", { name: /Move down/ });
    await expect(moveDown).toContainText(/Alt\+↓|⌥↓/);
    await moveDown.click();
    await expect
      .poll(columnNames)
      .toEqual(["id", "user_id", "total_cents", "status", "note", "placed_at"]);
  });

  test("an issue's fix button fixes it", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const issues = page.getByRole("complementary", { name: "Issues" });
    await expect(issues.getByText("reviews has no primary key")).toBeVisible();
    await issues
      .getByRole("listitem")
      .filter({ hasText: "reviews has no primary key" })
      .getByRole("button", { name: "Add an id primary key" })
      .click();
    await expect(issues.getByText("reviews has no primary key")).toHaveCount(0);
    await expect(page.locator('[data-table-node="reviews"]')).toContainText("id");
  });

  test("the left panel toggles with Ctrl+Shift+\\ and stays closed after a reload", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const tabs = page.getByRole("tablist", { name: "Left panel" });
    await expect(tabs).toBeVisible();
    await page.keyboard.press("Control+Shift+Backslash");
    await expect(tabs).toBeHidden();
    await page.reload();
    await expect(page.getByTestId("editor-title")).toBeVisible();
    await expect(tabs).toBeHidden();
  });

  test("menus show shortcuts and disable what is not available", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    const undo = page.getByRole("menuitem", { name: /Undo/ });
    await expect(undo).toHaveAttribute("aria-disabled", "true");
    await expect(undo).toContainText(/Ctrl\+Z|⌘Z/);
    await expect(page.getByRole("menuitem", { name: /Delete/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  test("View > Theme switches to dark and the choice is remembered", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(`${basePath}/d/online-shop`);
    const html = page.locator("html");
    await expect(html).not.toHaveClass(/dark/);
    await page.getByRole("button", { name: "View", exact: true }).click();
    await page.getByRole("menuitem", { name: "Theme" }).click();
    await page.getByRole("menuitemradio", { name: "Dark" }).click();
    await expect(html).toHaveClass(/dark/);
    await page.reload();
    await expect(html).toHaveClass(/dark/);
  });

  test("double-clicking a group header renames it, and a note opens for writing, with no new table", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await page
      .getByRole("button", { name: /^Group Accounts/ })
      .dblclick({ position: { x: 40, y: 10 } });
    const nameField = page
      .locator('[data-group-region="accounts"]')
      .getByRole("textbox", { name: "Group name" });
    await expect(nameField).toBeFocused();
    await nameField.fill("Customers");
    await nameField.press("Enter");
    await expect(page.getByRole("button", { name: /^Group Customers/ })).toBeVisible();

    const note = page.locator('[data-note-node="note-review-key"]');
    await note.scrollIntoViewIfNeeded();
    await note.dblclick({ position: { x: 30, y: 30 } });
    await expect(page.getByRole("textbox", { name: "Note text" })).toBeFocused();
    await expect(page.locator("[data-table-node]")).toHaveCount(17);
  });

  test("a selected group's toolbar changes its color, renames and deletes it; undo restores", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const header = page.getByRole("button", { name: /^Group Sales/ });
    const region = page.locator('[data-group-region="sales"]');
    const toolbar = page.getByRole("toolbar", { name: "Group" });
    const toggle = page.getByRole("button", { name: "Group color, rename and delete" });
    await expect(toggle).toHaveCount(0);
    await header.click({ position: { x: 40, y: 10 } });
    await expect(toolbar).toHaveCount(0);
    await toggle.click();
    await expect(toolbar.getByRole("radio")).toHaveCount(12);
    await expect(toolbar.getByRole("radio", { name: "Teal" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    await toolbar.getByRole("radio", { name: "Rose" }).click();
    await expect(toolbar.getByRole("radio", { name: "Rose" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(region).toHaveAttribute("style", /--group-color: var\(--table-rose\)/);
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);

    await toolbar.getByRole("button", { name: "Rename group" }).click();
    const nameField = region.getByRole("textbox", { name: "Group name" });
    await expect(nameField).toBeFocused();
    await nameField.fill("Orders");
    await nameField.press("Enter");
    await expect(page.getByRole("button", { name: /^Group Orders/ })).toBeVisible();

    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.getByRole("button", { name: /^Group Sales/ })).toBeVisible();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(region).toHaveAttribute("style", /--group-color: var\(--table-teal\)/);

    await page.getByRole("button", { name: /^Group Sales/ }).click({ position: { x: 40, y: 10 } });
    await toolbar.getByRole("button", { name: "Delete group" }).click();
    await expect(region).toHaveCount(0);
    await expect(page.locator("[data-table-node]")).toHaveCount(17);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(region).toHaveCount(1);
  });

  test("the Inspector shows a selected group's name, color and tables, and edits them", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await page
      .getByRole("button", { name: /^Group Catalog/ })
      .click({ position: { x: 40, y: 10 } });
    await expect(page.getByRole("tab", { name: "Inspector" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const settings = page.getByRole("region", { name: "Group settings" });
    const tables = settings.getByRole("region", { name: "Tables (3)" });
    await expect(tables.getByRole("button")).toHaveCount(3);
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);

    const nameField = settings.getByRole("textbox", { name: "Group name" });
    await expect(nameField).toHaveValue("Catalog");
    await nameField.fill("Products");
    await nameField.press("Tab");
    await expect(page.getByRole("button", { name: /^Group Products/ })).toBeVisible();

    await settings.locator("label").filter({ hasText: "Lime" }).click();
    await expect(settings.getByRole("radio", { name: "Lime" })).toBeChecked();
    await expect(page.locator('[data-group-region="catalog"]')).toHaveAttribute(
      "style",
      /--group-color: var\(--table-lime\)/,
    );

    await tables.getByRole("button").first().click();
    await expect(page.getByRole("region", { name: "Table settings" })).toBeVisible();
  });

  test("a new group takes the next color in turn", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await page.locator('[data-table-node="users"]').click({ position: { x: 60, y: 12 } });
    await page.getByRole("button", { name: "Group", exact: true }).click();
    const newGroup = page.getByRole("button", { name: /^Group Group 7/ });
    await expect(newGroup).toBeVisible();
    // The sample's groups are blue, teal, amber, pink, lime and cyan; after cyan the next free
    // color in the palette's order is green.
    const settings = page.getByRole("region", { name: "Group settings" });
    await page.getByRole("tab", { name: "Inspector" }).click();
    await expect(settings.getByRole("radio", { name: "Green" })).toBeChecked();
  });

  test("Shift-click selects several tables and the Group button puts them in a new group", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const users = page.locator('[data-table-node="users"]');
    const orders = page.locator('[data-table-node="orders"]');
    await users.click({ position: { x: 60, y: 12 } });
    await orders.click({ position: { x: 60, y: 12 }, modifiers: ["Shift"] });
    const settings = page.getByRole("region", { name: "Selected tables" });
    await expect(settings.getByRole("heading", { name: "2 tables selected" })).toBeVisible();
    await expect(settings.getByRole("combobox", { name: "Group" })).toHaveValue("");
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);

    // Shift-click again takes a table out; the other stays selected on its own.
    await orders.click({ position: { x: 60, y: 12 }, modifiers: ["Shift"] });
    await expect(settings).toHaveCount(0);
    await orders.click({ position: { x: 60, y: 12 }, modifiers: ["Shift"] });

    await page.getByRole("button", { name: "Group", exact: true }).click();
    const newGroup = page.getByRole("button", { name: "Group Group 7, 2 tables" });
    await expect(newGroup).toBeVisible();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(newGroup).toHaveCount(0);
  });

  test("Shift-drag on empty canvas draws a lasso that selects the tables it touches", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const users = await page.locator('[data-table-node="users"]').boundingBox();
    const orders = await page.locator('[data-table-node="orders"]').boundingBox();
    if (!users || !orders) {
      throw new Error("The users or orders table is not on screen");
    }
    // Start above users, away from the view's edge (where a drag scrolls the canvas).
    await page.keyboard.down("Shift");
    await page.mouse.move(users.x + 60, users.y - 70);
    await page.mouse.down();
    await page.mouse.move(orders.x + 20, orders.y + 20, { steps: 8 });
    await expect(page.locator("[data-lasso]")).toBeVisible();
    await page.mouse.up();
    await page.keyboard.up("Shift");
    await expect(page.locator("[data-lasso]")).toHaveCount(0);
    const settings = page.getByRole("region", { name: "Selected tables" });
    await expect(settings.getByRole("heading", { name: "2 tables selected" })).toBeVisible();
    await expect(settings.getByRole("button", { name: /^Locate / })).toHaveText([
      "users",
      "orders",
    ]);
  });

  test("Ctrl/Cmd+A selects every table; dragging one moves them all and Delete removes them, one undo step each", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const users = page.locator('[data-table-node="users"]');
    const reviews = page.locator('[data-table-node="reviews"]');
    await users.click({ position: { x: 60, y: 12 } });
    await page.keyboard.press("ControlOrMeta+a");
    const settings = page.getByRole("region", { name: "Selected tables" });
    await expect(settings.getByRole("heading", { name: "17 tables selected" })).toBeVisible();

    const usersBefore = await users.boundingBox();
    const reviewsBefore = await reviews.boundingBox();
    if (!usersBefore || !reviewsBefore) {
      throw new Error("The users or reviews table is not on screen");
    }
    await page.mouse.move(usersBefore.x + 60, usersBefore.y + 12);
    await page.mouse.down();
    await page.mouse.move(usersBefore.x + 60, usersBefore.y + 92, { steps: 8 });
    await page.mouse.up();
    const reviewsAfter = await reviews.boundingBox();
    expect(Math.abs((reviewsAfter?.y ?? 0) - reviewsBefore.y - 80)).toBeLessThan(12);
    await expect(settings.getByRole("heading", { name: "17 tables selected" })).toBeVisible();
    await page.keyboard.press("ControlOrMeta+z");
    await expect
      .poll(async () => Math.abs(((await reviews.boundingBox())?.y ?? 0) - reviewsBefore.y))
      .toBeLessThan(2);

    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Delete");
    await expect(page.locator("[data-table-node]")).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.locator("[data-table-node]")).toHaveCount(17);
  });

  test("the Inspector moves several selected tables into an existing group", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await page.locator('[data-table-node="users"]').click({ position: { x: 60, y: 12 } });
    await page
      .locator('[data-table-node="products"]')
      .click({ position: { x: 60, y: 12 }, modifiers: ["Shift"] });
    const settings = page.getByRole("region", { name: "Selected tables" });
    await settings.getByRole("combobox", { name: "Group" }).selectOption({ label: "Sales" });
    await expect(page.getByRole("button", { name: "Group Sales, 4 tables" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Group Accounts/ })).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.getByRole("button", { name: "Group Sales, 2 tables" })).toBeVisible();
  });

  test("a selected line has handles on its corners and segments; Tidy line straightens it", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const hitPath = page.locator("svg path.pointer-events-auto").nth(2);
    const lineBox = await hitPath.boundingBox();
    if (!lineBox) {
      throw new Error("The relationship line is not on screen");
    }
    await hitPath.dispatchEvent("pointerdown", {
      pointerId: 1,
      button: 0,
      clientX: lineBox.x + lineBox.width / 2,
      clientY: lineBox.y + lineBox.height / 2,
    });
    await page.mouse.up();
    const corners = page.locator("[data-line-corner]");
    await expect(corners.first()).toBeVisible();
    const automaticPath = await hitPath.getAttribute("d");

    async function dragHandle(handle: Locator, deltaX: number, deltaY: number) {
      const box = await handle.boundingBox();
      if (!box) {
        throw new Error("The handle is not on screen");
      }
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + deltaX, box.y + box.height / 2 + deltaY, {
        steps: 8,
      });
      await page.mouse.up();
    }

    // A corner by a table adds a step there; the free grip goes once the line is shaped by hand.
    await dragHandle(corners.first(), 40, 60);
    await expect(corners).toHaveCount(4);
    await expect(page.locator("span.cursor-move.ring-4")).toHaveCount(0);
    const shapedPath = await hitPath.getAttribute("d");
    expect(shapedPath).not.toBe(automaticPath);

    // A segment slides sideways and keeps the corners it has.
    const horizontalSegment = page.locator('[data-line-segment="horizontal"]').first();
    await dragHandle(horizontalSegment, 0, 30);
    await expect(corners).toHaveCount(4);
    await expect(hitPath).not.toHaveAttribute("d", shapedPath ?? "");

    await page.getByRole("button", { name: "Options", exact: true }).click();
    await page.getByRole("button", { name: "Tidy line" }).click();
    await expect(corners).toHaveCount(2);
    await expect(page.getByRole("button", { name: "Tidy line" })).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(corners).toHaveCount(4);

    await page.getByRole("button", { name: "Reset line" }).click();
    await expect(hitPath).toHaveAttribute("d", automaticPath ?? "");
  });

  test("the arrow between a relationship's ends shows and reverses which way its line flows", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const hitPath = page.locator("svg path.pointer-events-auto").first();
    const lineBox = await hitPath.boundingBox();
    if (!lineBox) {
      throw new Error("The relationship line is not on screen");
    }
    await hitPath.dispatchEvent("pointerdown", {
      pointerId: 1,
      button: 0,
      clientX: lineBox.x + lineBox.width / 2,
      clientY: lineBox.y + lineBox.height / 2,
    });
    await page.mouse.up();
    await page.getByRole("button", { name: "Options", exact: true }).click();
    const arrow = page.getByRole("button", { name: /^The line flows from / });
    const drawnLine = page.locator("path.relationship-line-selected");
    const directionBefore = await arrow.getAttribute("data-flow-direction");
    await expect(drawnLine).not.toHaveClass(/relationship-flow-reversed/);
    await arrow.click();
    await expect(arrow).not.toHaveAttribute("data-flow-direction", directionBefore ?? "");
    await expect(drawnLine).toHaveClass(/relationship-flow-reversed/);
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);
    await arrow.click();
    await expect(arrow).toHaveAttribute("data-flow-direction", directionBefore ?? "");
    await expect(drawnLine).not.toHaveClass(/relationship-flow-reversed/);
  });

  test("a selected table's corners resize its width, never below its name; double-click fits it", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const users = page.locator('[data-table-node="users"]');
    await expect(page.locator("[data-table-resize-corner]")).toHaveCount(0);
    await users.click({ position: { x: 60, y: 12 } });
    const before = await users.boundingBox();
    const rightCorner = page.locator('[data-table-resize-corner="right"]').last();
    const cornerBox = await rightCorner.boundingBox();
    if (!before || !cornerBox) {
      throw new Error("The users table or its corner is not on screen");
    }
    await page.mouse.move(cornerBox.x + cornerBox.width / 2, cornerBox.y + cornerBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(cornerBox.x + 80, cornerBox.y + 40, { steps: 8 });
    await page.mouse.up();
    const wider = await users.boundingBox();
    expect((wider?.width ?? 0) - before.width).toBeGreaterThan(60);
    expect(Math.abs((wider?.height ?? 0) - before.height)).toBeLessThan(1);

    // Dragging the left corner far right stops where the name still fits.
    const leftCorner = await page
      .locator('[data-table-resize-corner="left"]')
      .first()
      .boundingBox();
    if (!leftCorner) {
      throw new Error("The left corner is not on screen");
    }
    await page.mouse.move(
      leftCorner.x + leftCorner.width / 2,
      leftCorner.y + leftCorner.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(leftCorner.x + 600, leftCorner.y, { steps: 10 });
    await page.mouse.up();
    const narrowest = await users.boundingBox();
    expect(narrowest?.width ?? 0).toBeGreaterThan(30);
    expect(narrowest?.width ?? 0).toBeLessThan(before.width);
    await expect(users.getByText("users", { exact: true })).toBeVisible();

    await page.locator('[data-table-resize-corner="right"]').last().dblclick();
    const fitted = await users.boundingBox();
    expect(fitted?.width ?? 0).toBeGreaterThan(narrowest?.width ?? 0);
    await page.keyboard.press("ControlOrMeta+z");
    await page.keyboard.press("ControlOrMeta+z");
    await page.keyboard.press("ControlOrMeta+z");
    await expect
      .poll(async () => Math.round((await users.boundingBox())?.width ?? 0))
      .toBe(Math.round(before.width));
  });

  test("groups in the Tables list reorder by drag or Alt+arrows, and their target locates them", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const panel = page.getByRole("tabpanel", { name: "Tables" });
    const folderNames = panel.locator("[data-group-folder]");
    const order = async () =>
      folderNames.evaluateAll((folders) =>
        folders.map((folder) => folder.getAttribute("data-group-folder")),
      );
    const laterGroups = ["marketing", "fulfillment", "supply"];
    await expect.poll(order).toEqual(["accounts", "sales", "catalog", ...laterGroups]);

    // Drag Catalog's grip above Accounts; the grip sits level with the header's middle.
    const catalogHeader = panel.getByRole("button", { name: /^Catalog/ });
    await catalogHeader.hover();
    const gripIcon = await panel.locator('[data-group-grip="catalog"] svg').boundingBox();
    const headerBox = await catalogHeader.boundingBox();
    expect(
      Math.abs(
        (gripIcon?.y ?? 0) +
          (gripIcon?.height ?? 0) / 2 -
          ((headerBox?.y ?? 0) + (headerBox?.height ?? 0) / 2),
      ),
    ).toBeLessThan(1);
    const grip = await panel.locator('[data-group-grip="catalog"]').boundingBox();
    const accounts = await panel.locator('[data-group-folder="accounts"]').boundingBox();
    if (!grip || !accounts) {
      throw new Error("The Catalog grip or the Accounts folder is not on screen");
    }
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2, accounts.y + 4, { steps: 10 });
    await page.mouse.up();
    await expect.poll(order).toEqual(["catalog", "accounts", "sales", ...laterGroups]);

    await panel.getByRole("button", { name: /^Sales/ }).focus();
    await page.keyboard.press("Alt+ArrowUp");
    await expect.poll(order).toEqual(["catalog", "sales", "accounts", ...laterGroups]);
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(order).toEqual(["catalog", "accounts", "sales", ...laterGroups]);

    await panel.getByRole("button", { name: "Locate group Sales on the canvas" }).click();
    await expect(page.getByRole("button", { name: /^Group Sales/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByRole("button", { name: /^Group Sales/ })).toBeInViewport();
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);
  });

  test("Reset all positions asks first, then lays out every table by relationships; undo restores", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const orders = page.locator('[data-table-node="orders"]');
    const users = page.locator('[data-table-node="users"]');
    const ordersBefore = await orders.boundingBox();
    if (!ordersBefore) {
      throw new Error("The orders table is not on screen");
    }
    const openDialog = async () => {
      await page.getByRole("button", { name: "More canvas options" }).click();
      await page.getByRole("menuitem", { name: /^Reset all positions/ }).click();
    };

    await openDialog();
    const dialog = page.getByRole("dialog", {
      name: "Are you sure you want to reset all positions?",
    });
    await expect(dialog).toBeVisible();
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
    expect(await orders.boundingBox()).toEqual(ordersBefore);

    await openDialog();
    await dialog.getByRole("button", { name: "Reset all positions" }).click();
    await expect(dialog).toHaveCount(0);
    // orders points at users, so it sits to the right of users.
    await expect
      .poll(async () => {
        const ordersBox = await orders.boundingBox();
        const usersBox = await users.boundingBox();
        return (ordersBox?.x ?? 0) > (usersBox?.x ?? 0) + (usersBox?.width ?? 0);
      })
      .toBe(true);
    const ordersAfter = await orders.boundingBox();
    expect(ordersAfter).not.toEqual(ordersBefore);

    await page.keyboard.press("ControlOrMeta+z");
    await page.getByRole("button", { name: "Fit to view" }).click();
    await expect
      .poll(async () => JSON.stringify(await orders.boundingBox()))
      .toBe(JSON.stringify(ordersBefore));
  });

  test("on PostgreSQL, enum makes a named type with values that other columns can share", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const panel = page.getByRole("tabpanel", { name: "Tables" });
    await panel.getByRole("button", { name: /^orders/ }).click();
    const statusType = panel.getByRole("combobox", { name: "Type of column status" });
    await statusType.fill("enum");
    await statusType.press("Enter");
    const valueField = panel.getByRole("textbox", { name: "Add a value to status" });
    await expect(valueField).toBeFocused();
    await valueField.fill("draft");
    await valueField.press("Enter");
    await valueField.fill("paid, shipped");
    await valueField.press("Enter");
    const values = panel.getByRole("list", { name: "Values of status" });
    await expect(values.locator("[data-enum-chip]")).toHaveText(["draft", "paid", "shipped"]);
    await expect(panel.getByRole("textbox", { name: "Enum type name of status" })).toHaveValue(
      "orders_status",
    );

    // Alt+Right moves a value, x removes one, Backspace in the empty field the last one.
    await values.locator("[data-enum-chip]").first().focus();
    await page.keyboard.press("Alt+ArrowRight");
    await expect(values.locator("[data-enum-chip]")).toHaveText(["paid", "draft", "shipped"]);
    await values.getByRole("button", { name: "Remove value paid" }).click();
    await valueField.focus();
    await valueField.press("Backspace");
    await expect(values.locator("[data-enum-chip]")).toHaveText(["draft"]);
    // Escape leaves the field (the table stays open), so Ctrl/Cmd+Z undoes the diagram change.
    await valueField.press("Escape");
    await expect(values).toBeVisible();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(values.locator("[data-enum-chip]")).toHaveText(["draft", "shipped"]);

    // The type picker lists the enum by name; a second column picking it shares its values.
    const noteType = panel.getByRole("combobox", { name: "Type of column note" });
    await noteType.fill("orders_st");
    await expect(page.getByRole("option", { name: /orders_status/ })).toBeVisible();
    await noteType.press("Enter");
    await expect(panel.getByText("shared by 2 columns").first()).toBeVisible();

    const canvasType = page.locator('[data-column-row="orders.status"] [title^="orders_status"]');
    await expect(canvasType).toHaveText("orders_status");
    await expect(canvasType).toHaveAttribute("title", "orders_status: draft, shipped");
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);
  });

  test("the dialect switch maps types; MySQL enum values belong to the column and show in its type", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const dialectButton = page.getByRole("button", { name: /^Dialect: / });
    await expect(dialectButton).toHaveText("PostgreSQL");
    await dialectButton.click();
    await page.getByRole("menuitemradio", { name: "MySQL" }).click();
    await expect(dialectButton).toHaveText("MySQL");
    const idType = page.locator('[data-column-row="users.id"]');
    await expect(idType).toContainText("char(36)");

    const panel = page.getByRole("tabpanel", { name: "Tables" });
    await panel.getByRole("button", { name: /^orders/ }).click();
    const statusType = panel.getByRole("combobox", { name: "Type of column status" });
    await statusType.fill("set");
    await statusType.press("Enter");
    const valueField = panel.getByRole("textbox", { name: "Add a value to status" });
    await valueField.fill("gift, express");
    await valueField.press("Enter");
    await expect(page.locator('[data-column-row="orders.status"]')).toContainText(
      "set('gift','express')",
    );
    await expect(panel.getByRole("textbox", { name: "Enum type name of status" })).toHaveCount(0);

    // Back on PostgreSQL the values become a named enum of their own; undo returns to MySQL.
    await dialectButton.click();
    await page.getByRole("menuitemradio", { name: "PostgreSQL" }).click();
    await expect(idType).toContainText("uuid");
    await expect(panel.getByRole("textbox", { name: "Enum type name of status" })).toHaveValue(
      "orders_status",
    );
    await page.keyboard.press("ControlOrMeta+z");
    await expect(dialectButton).toHaveText("MySQL");
  });

  test("presentation mode shows the canvas alone with drawing tools; drawings go when it stops", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await page.getByRole("button", { name: "Present" }).click();
    const bar = page.getByRole("toolbar", { name: "Presentation tools" });
    await expect(bar).toBeVisible();
    await expect(page.getByTestId("editor-title")).toHaveCount(0);
    await expect(page.getByTestId("status-bar")).toHaveCount(0);
    await expect(page.getByRole("tablist", { name: "Left panel" })).toHaveCount(0);
    await expect(page.getByRole("toolbar", { name: "Canvas tools" })).toHaveCount(0);
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);

    const users = page.locator('[data-table-node="users"]');
    await expect
      .poll(async () => JSON.stringify(await users.boundingBox()), { intervals: [300] })
      .toBe(JSON.stringify(await users.boundingBox()));
    const usersBox = await users.boundingBox();
    if (!usersBox) {
      throw new Error("The users table is not on screen");
    }
    const drawLine = async (fromX: number, fromY: number, toX: number, toY: number) => {
      await page.mouse.move(fromX, fromY);
      await page.mouse.down();
      await page.mouse.move(toX, toY, { steps: 6 });
      await page.mouse.up();
    };

    // The laser pointer is the tool presenting starts with; every tool names itself on hover.
    await expect(bar.getByRole("radio", { name: "Laser pointer" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    // The bar offers full screen (the browser's; headless runs only show the button).
    await expect(bar.getByRole("button", { name: "Full screen" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await bar.getByRole("radio", { name: "Highlighter" }).hover();
    await expect(page.locator("[data-slot=tooltip-content]")).toHaveText("Highlighter");

    // The pen draws over a table without moving or selecting it.
    await bar.getByRole("radio", { name: "Pen" }).click();
    await drawLine(usersBox.x + 10, usersBox.y + 10, usersBox.x + 90, usersBox.y + 40);
    await expect(page.locator('[data-drawing="pen"]')).toHaveCount(1);
    expect(await users.boundingBox()).toEqual(usersBox);
    await expect(users).toHaveAttribute("aria-pressed", "false");

    await bar.getByRole("radio", { name: "Highlighter" }).click();
    await drawLine(usersBox.x, usersBox.y + 60, usersBox.x + 100, usersBox.y + 60);
    await bar.getByRole("radio", { name: "Arrow" }).click();
    await bar.getByRole("radio", { name: "Blue" }).click();
    await drawLine(usersBox.x + 200, usersBox.y + 200, usersBox.x + 120, usersBox.y + 90);
    await bar.getByRole("radio", { name: "Box" }).click();
    await drawLine(usersBox.x + 240, usersBox.y + 160, usersBox.x + 320, usersBox.y + 220);
    await expect(page.locator("[data-drawing]")).toHaveCount(4);

    // The laser leaves no drawing.
    await bar.getByRole("radio", { name: "Laser pointer" }).click();
    await page.mouse.move(usersBox.x + 300, usersBox.y + 300);
    await page.mouse.move(usersBox.x + 340, usersBox.y + 320, { steps: 4 });
    const laserDot = page.locator("[data-laser-dot]");
    await expect(laserDot).toBeVisible();
    // The laser follows the chosen color (blue, picked for the arrow) and size.
    await expect(laserDot).toHaveAttribute("data-laser-color", "blue");
    const mediumRadius = Number(await laserDot.getAttribute("r"));
    await bar.getByRole("radio", { name: "Thick" }).click();
    await page.mouse.move(usersBox.x + 350, usersBox.y + 330, { steps: 2 });
    await expect
      .poll(async () => Number(await laserDot.getAttribute("r")))
      .toBeGreaterThan(mediumRadius);
    await bar.getByRole("radio", { name: "Medium" }).click();
    await expect(page.locator("[data-drawing]")).toHaveCount(4);

    // The eraser removes the whole stroke it touches; undo brings it back; Clear all clears.
    await bar.getByRole("radio", { name: "Eraser" }).click();
    await drawLine(usersBox.x + 50, usersBox.y + 5, usersBox.x + 50, usersBox.y + 45);
    await expect(page.locator('[data-drawing="pen"]')).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.locator('[data-drawing="pen"]')).toHaveCount(1);
    await bar.getByRole("button", { name: "Clear all drawings" }).click();
    await expect(page.locator("[data-drawing]")).toHaveCount(0);
    await bar.getByRole("button", { name: "Undo drawing" }).click();
    await expect(page.locator("[data-drawing]")).toHaveCount(4);

    await page.keyboard.press("Escape");
    await expect(bar).toHaveCount(0);
    await expect(page.getByTestId("editor-title")).toBeVisible();
    await expect(page.locator("[data-drawing]")).toHaveCount(0);
    await page.getByRole("button", { name: "Present" }).click();
    await expect(page.locator("[data-drawing]")).toHaveCount(0);
    await expect(bar.getByRole("radio", { name: "Laser pointer" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  test("the presentation Text tool writes on the canvas; a text can be edited and erased", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await page.getByRole("button", { name: "Present" }).click();
    const bar = page.getByRole("toolbar", { name: "Presentation tools" });
    const users = page.locator('[data-table-node="users"]');
    await expect
      .poll(async () => JSON.stringify(await users.boundingBox()), { intervals: [300] })
      .toBe(JSON.stringify(await users.boundingBox()));
    const usersBox = await users.boundingBox();
    if (!usersBox) {
      throw new Error("The users table is not on screen");
    }
    await bar.getByRole("radio", { name: "Text" }).click();
    await expect(bar.getByRole("radio", { name: "Large text" })).toBeVisible();
    await bar.getByRole("radio", { name: "Green" }).click();
    await page.mouse.click(usersBox.x + 20, usersBox.y + usersBox.height + 40);
    const field = page.getByRole("textbox", { name: /^Text to show on the canvas/ });
    await expect(field).toBeFocused();
    await field.pressSequentially("Start here");
    await field.press("Shift+Enter");
    await field.pressSequentially("then orders");
    await field.press("Enter");
    const writtenText = page.locator('[data-drawing="text"]');
    await expect(writtenText).toHaveCount(1);
    await expect(writtenText).toContainText("Start here");
    await expect(writtenText.locator("tspan")).toHaveCount(2);

    // Double-click edits it (with any tool); Escape in the field cancels without leaving. The
    // drawing lets presses through to the canvas, so the mouse goes to where it is drawn.
    const doubleClickText = async () => {
      const box = await writtenText.boundingBox();
      if (!box) {
        throw new Error("The text is not on screen");
      }
      await page.mouse.dblclick(box.x + box.width / 4, box.y + box.height / 2);
    };
    await bar.getByRole("radio", { name: "Laser pointer" }).click();
    await doubleClickText();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("Start here\nthen orders");
    await field.fill("Look here");
    await field.press("Enter");
    await expect(writtenText).toHaveText("Look here");
    await doubleClickText();
    await field.press("Escape");
    await expect(bar).toBeVisible();
    await expect(writtenText).toHaveText("Look here");

    // The eraser removes it; drawing undo brings it back.
    await bar.getByRole("radio", { name: "Eraser" }).click();
    const textBox = await writtenText.boundingBox();
    if (!textBox) {
      throw new Error("The text is not on screen");
    }
    await page.mouse.click(textBox.x + textBox.width / 2, textBox.y + textBox.height / 2);
    await expect(writtenText).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(writtenText).toHaveCount(1);
  });

  test("the Tables list collapses and expands every group, and every table's columns", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const panel = page.getByRole("tabpanel", { name: "Tables" });
    const groupHeaders = panel.locator("[data-group-folder] > div > button[aria-expanded]");
    await expect(groupHeaders).toHaveCount(6);
    await expect(groupHeaders.first()).toHaveAttribute("aria-expanded", "true");

    await panel.getByRole("button", { name: "Collapse all groups" }).click();
    for (const header of await groupHeaders.all()) {
      await expect(header).toHaveAttribute("aria-expanded", "false");
    }
    await expect(panel.getByRole("button", { name: /^orders/ })).toHaveCount(0);
    await panel.getByRole("button", { name: "Expand all groups" }).click();
    for (const header of await groupHeaders.all()) {
      await expect(header).toHaveAttribute("aria-expanded", "true");
    }

    await panel.getByRole("button", { name: "Expand all tables, showing their columns" }).click();
    const usersColumns = panel.getByRole("list", { name: "Columns of users" });
    await expect(usersColumns.getByRole("listitem")).toHaveCount(5);
    await expect(usersColumns).toContainText("varchar(255)");
    // A table with no columns lists none.
    await expect(panel.getByRole("list", { name: "Columns of archived_orders" })).toHaveCount(0);
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);

    // Clicking a table still opens it for editing; Collapse all tables closes it too.
    await panel.getByRole("button", { name: /^orders/ }).click();
    await expect(panel.getByRole("region", { name: "Edit table orders" })).toBeVisible();
    await panel.getByRole("button", { name: "Collapse all tables" }).click();
    await expect(panel.getByRole("region", { name: "Edit table orders" })).toHaveCount(0);
    await expect(usersColumns).toHaveCount(0);
  });

  test("the MySQL blog sample opens from the start page in the same editor, on MySQL", async ({
    page,
  }) => {
    await page.goto(`${basePath}/`);
    await page.getByRole("link", { name: /Blog/ }).click();
    await expect(page.getByTestId("editor-title")).toHaveText("Blog");
    await expect(page.locator("[data-table-node]")).toHaveCount(14);
    await expect(page.getByRole("button", { name: /^Dialect: / })).toHaveText("MySQL");
    const usersId = page.locator('[data-column-row="users.id"]');
    await expect(usersId).toContainText("int unsigned");
    await expect(usersId.locator("[data-auto-increment]")).toHaveText("AI");
    await expect(page.locator('[data-column-row="users.role"]')).toContainText("enum('reader'");
    await expect(
      page.locator('[data-column-row="users.role"] [data-default-value]'),
    ).toHaveAttribute("title", "Default 'reader'");
    await expect(page.locator('[data-column-row="posts.flags"]')).toContainText("set('featured'");
    // The same editor: groups, the Tables list, the dialect switch and presentation mode.
    await expect(page.getByRole("button", { name: /^Group People/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Present" })).toBeVisible();
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);
  });

  test("a column's attributes set its default, auto increment and, on MySQL, unsigned", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const panel = page.getByRole("tabpanel", { name: "Tables" });
    await panel.getByRole("button", { name: /^orders/ }).click();
    const placedAt = panel.locator('[data-column-editor="orders.placed_at"]');
    await placedAt.hover();
    await placedAt.getByRole("button", { name: "More actions for column placed_at" }).click();
    await page.getByRole("menuitem", { name: "Attributes" }).click();
    const attributes = panel.getByRole("group", { name: "Attributes of placed_at" });
    await attributes.getByRole("textbox", { name: "Default" }).fill("now()");
    await attributes.getByRole("textbox", { name: "Default" }).press("Enter");
    await expect(
      page.locator('[data-column-row="orders.placed_at"] [data-default-value]'),
    ).toHaveAttribute("title", "Default now()");
    // PostgreSQL has no unsigned; auto increment is an identity column there.
    await expect(attributes.getByRole("checkbox", { name: "Unsigned" })).toHaveCount(0);

    // The toggle on the row opens the attributes in one click, and is lit while it has some.
    const totalCents = panel.locator('[data-column-editor="orders.total_cents"]');
    const attributesToggle = totalCents.getByRole("button", {
      name: "Attributes of column total_cents",
    });
    await attributesToggle.click();
    await expect(attributesToggle).toHaveAttribute("aria-pressed", "true");
    const totalAttributes = panel.getByRole("group", { name: "Attributes of total_cents" });
    await totalAttributes.getByRole("checkbox", { name: "Identity (auto increment)" }).check();
    await expect(
      page.locator('[data-column-row="orders.total_cents"] [data-auto-increment]'),
    ).toBeVisible();
    // Lit: its color differs from a column without attributes (note).
    const unlitToggle = panel.getByRole("button", { name: "Attributes of column note" });
    const colorOf = (toggle: Locator) =>
      toggle.evaluate((element) => getComputedStyle(element).color);
    await expect
      .poll(async () => (await colorOf(attributesToggle)) !== (await colorOf(unlitToggle)))
      .toBe(true);

    await page.getByRole("button", { name: /^Dialect: / }).click();
    await page.getByRole("menuitemradio", { name: "MySQL" }).click();
    await expect(
      page.locator('[data-column-row="orders.placed_at"] [data-default-value]'),
    ).toHaveAttribute("title", "Default CURRENT_TIMESTAMP");
    await totalAttributes.getByRole("checkbox", { name: "Unsigned" }).check();
    await expect(page.locator('[data-column-row="orders.total_cents"]')).toContainText(
      "int unsigned",
    );
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);
  });

  test("double-clicking a table on the canvas opens its collapsed group and the table in the list", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const panel = page.getByRole("tabpanel", { name: "Tables" });
    await panel.getByRole("button", { name: "Collapse all groups" }).click();
    const salesHeader = panel.locator('[data-group-folder="sales"] > div > button[aria-expanded]');
    await expect(salesHeader).toHaveAttribute("aria-expanded", "false");
    await page.locator('[data-table-node="orders"]').dblclick({ position: { x: 60, y: 12 } });
    await expect(salesHeader).toHaveAttribute("aria-expanded", "true");
    const ordersEditor = panel.getByRole("region", { name: "Edit table orders" });
    await expect(ordersEditor).toBeInViewport();
    // Other groups stay collapsed.
    await expect(
      panel.locator('[data-group-folder="catalog"] > div > button[aria-expanded]'),
    ).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("[data-table-node]")).toHaveCount(17);
  });

  test("copy, paste, duplicate and cut tables with the lines between them, and notes", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const tables = page.locator("[data-table-node]");
    await page.locator('[data-table-node="users"]').click({ position: { x: 60, y: 12 } });
    await page
      .locator('[data-table-node="orders"]')
      .click({ position: { x: 60, y: 12 }, modifiers: ["Shift"] });
    const linesBefore = await page.locator("[data-relationship-hit]").count();
    await page.keyboard.press("ControlOrMeta+c");
    await page.keyboard.press("ControlOrMeta+v");
    await expect(tables).toHaveCount(19);
    await expect(page.getByRole("button", { name: /^Table users_copy,/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Table orders_copy,/ })).toBeVisible();
    // The line from orders to users came along between the copies.
    await expect(page.locator("[data-relationship-hit]")).toHaveCount(linesBefore + 1);
    await expect(
      page.getByRole("region", { name: "Selected tables" }).getByRole("heading"),
    ).toHaveText("2 tables selected");

    await page.locator('[data-table-node="reviews"]').click({ position: { x: 60, y: 12 } });
    await page.keyboard.press("ControlOrMeta+d");
    await expect(page.getByRole("button", { name: /^Table reviews_copy,/ })).toBeVisible();

    // The table's ... menu in the Tables list duplicates it too.
    const panel = page.getByRole("tabpanel", { name: "Tables" });
    await panel.getByRole("button", { name: /^categories/ }).click();
    await panel.getByRole("button", { name: "More actions for categories" }).click();
    // Move to group lists No group first.
    await page.getByRole("menuitem", { name: "Move to group" }).hover();
    await expect(page.getByRole("menuitemradio").first()).toHaveText("No group");
    await page.keyboard.press("ArrowLeft");
    await page.getByRole("menuitem", { name: /^Duplicate table/ }).click();
    await expect(page.getByRole("button", { name: /^Table categories_copy,/ })).toBeVisible();

    const note = page.locator('[data-note-node="note-review-key"]');
    await note.click({ position: { x: 20, y: 20 } });
    await page.keyboard.press("ControlOrMeta+x");
    await expect(note).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+v");
    await expect(page.locator("[data-note-node]")).toHaveCount(3);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.locator("[data-note-node]")).toHaveCount(2);
  });

  test("right-click menus offer the actions for a table, several tables, a line and the canvas", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const menu = page.locator("[data-canvas-context-menu]");
    const users = page.locator('[data-table-node="users"]');
    await users.click({ position: { x: 60, y: 30 }, button: "right" });
    await expect(menu.getByRole("menuitem", { name: /^Rename/ })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "Collapse" })).toBeVisible();
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);
    await menu.getByRole("menuitem", { name: "Collapse" }).click();
    await expect(users.locator("[data-collapsed-count]")).toHaveText("5 cols");

    // Several selected tables: the menu groups them.
    await page.locator('[data-table-node="orders"]').click({ position: { x: 60, y: 12 } });
    await page
      .locator('[data-table-node="order_items"]')
      .click({ position: { x: 60, y: 12 }, modifiers: ["Shift"] });
    await page
      .locator('[data-table-node="order_items"]')
      .click({ position: { x: 60, y: 40 }, button: "right" });
    await expect(menu.getByText("2 tables selected")).toBeVisible();
    await menu.getByRole("menuitem", { name: /^Group them/ }).click();
    await expect(page.getByRole("button", { name: /^Group Group 7, 2 tables/ })).toBeVisible();
    await expect(menu).toHaveCount(0);

    // Empty canvas: add a table where it was right-clicked.
    const canvas = page.getByRole("region", { name: "Diagram canvas" });
    const canvasBox = await canvas.boundingBox();
    if (!canvasBox) {
      throw new Error("The canvas is not on screen");
    }
    // The fit-to-view margin keeps the canvas's top-left corner empty.
    await page.mouse.click(canvasBox.x + 12, canvasBox.y + 60, { button: "right" });
    await menu.getByRole("menuitem", { name: /^Add a table here/ }).click();
    await expect(page.locator("[data-table-node]")).toHaveCount(18);
  });

  test("Arrange aligns and spreads selected tables; dragging a table shows snap guides", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const users = page.locator('[data-table-node="users"]');
    const products = page.locator('[data-table-node="products"]');
    const reviews = page.locator('[data-table-node="reviews"]');
    await users.click({ position: { x: 60, y: 12 } });
    await products.click({ position: { x: 60, y: 12 }, modifiers: ["Shift"] });
    await reviews.click({ position: { x: 60, y: 12 }, modifiers: ["Shift"] });
    const arrange = page.getByRole("group", { name: "Arrange" });
    await arrange.getByRole("button", { name: "Align tops" }).click();
    const tops = async () =>
      Promise.all([users, products, reviews].map(async (table) => (await table.boundingBox())?.y));
    await expect.poll(async () => new Set(await tops()).size).toBe(1);
    await arrange.getByRole("button", { name: "Equal gaps across" }).click();
    await page.keyboard.press("Escape");
    await page.keyboard.press("ControlOrMeta+z");
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(async () => new Set(await tops()).size).toBe(2);

    // Drag orders close to order_items' top: a guide shows while dragging, and it lines up.
    const orders = page.locator('[data-table-node="orders"]');
    const ordersBox = await orders.boundingBox();
    if (!ordersBox) {
      throw new Error("The orders table is not on screen");
    }
    await page.mouse.move(ordersBox.x + 60, ordersBox.y + 12);
    await page.mouse.down();
    await page.mouse.move(ordersBox.x + 60, ordersBox.y + 16, { steps: 4 });
    await expect(page.locator('[data-alignment-guide="horizontal"]')).toBeVisible();
    await page.mouse.up();
    await expect(page.locator("[data-alignment-guide]")).toHaveCount(0);
  });

  test("arrow keys nudge the selection, undone at once, and the undo toast offers Redo", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const users = page.locator('[data-table-node="users"]');
    await users.click({ position: { x: 60, y: 12 } });
    const before = await users.boundingBox();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Shift+ArrowDown");
    const after = await users.boundingBox();
    expect((after?.x ?? 0) - (before?.x ?? 0)).toBeGreaterThan(5);
    expect((after?.y ?? 0) - (before?.y ?? 0)).toBeGreaterThan(10);
    await page.keyboard.press("ControlOrMeta+z");
    await expect
      .poll(async () => JSON.stringify(await users.boundingBox()))
      .toBe(JSON.stringify(before));
    const toastMessage = page
      .getByRole("region", { name: /^Notifications/ })
      .getByText("Undone: Table users moved");
    await expect(toastMessage).toBeVisible();
    await page
      .getByRole("region", { name: /^Notifications/ })
      .getByRole("button", { name: "Redo" })
      .click();
    await expect
      .poll(async () => JSON.stringify(await users.boundingBox()))
      .toBe(JSON.stringify(after));
  });

  test("the keyboard shortcuts sheet opens from Help and Ctrl/Cmd+/", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await expect(page.locator("[data-table-node]").first()).toBeVisible();
    await page.keyboard.press("ControlOrMeta+/");
    const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("region", { name: "Selection" })).toContainText(
      "Select every table",
    );
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await page.getByRole("button", { name: "Help", exact: true }).click();
    await page.getByRole("menuitem", { name: /^Keyboard shortcuts/ }).click();
    await expect(sheet).toBeVisible();
  });

  test("Shift+2 zooms to the selection; hovering a line names it; a table collapses to its header", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const zoomLabel = page.getByRole("button", { name: /Zoom level|%/ }).filter({ hasText: "%" });
    const users = page.locator('[data-table-node="users"]');
    await users.click({ position: { x: 60, y: 12 } });
    await page.keyboard.press("Shift+Digit2");
    await expect(zoomLabel).toContainText("100%");
    await expect(users).toBeInViewport();

    // Hovering a line highlights it and names its two columns.
    await page.keyboard.press("Shift+Digit1");
    const hitPath = page.locator('[data-relationship-hit="orders.user_id->users.id"]');
    const box = await hitPath.boundingBox();
    if (!box) {
      throw new Error("The line is not on screen");
    }
    await hitPath.dispatchEvent("pointermove", {
      clientX: box.x + box.width / 2,
      clientY: box.y + box.height / 2,
    });
    await expect(page.locator("[data-line-hover-label]")).toHaveText(
      "orders.user_id → users.id (N:1)",
    );

    // The chevron collapses a table; lines then meet its header.
    const heightBefore = (await users.boundingBox())?.height ?? 0;
    await users.hover();
    await users.locator("[data-collapse-toggle]").click();
    await expect(users.locator("[data-collapsed-count]")).toHaveText("5 cols");
    expect((await users.boundingBox())?.height ?? 0).toBeLessThan(heightBefore / 2);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(users.locator("[data-collapsed-count]")).toHaveCount(0);
  });

  test("the command palette finds tables, columns and actions and runs them", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await expect(page.locator("[data-table-node]").first()).toBeVisible();
    await page.keyboard.press("ControlOrMeta+k");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    const search = palette.getByRole("combobox", { name: "Search actions, tables and columns" });
    await expect(search).toBeFocused();
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);
    await search.fill("order_items");
    await expect(palette.getByRole("option", { name: /^order_items/ }).first()).toBeVisible();
    await search.press("Enter");
    await expect(palette).toHaveCount(0);
    await expect(
      page
        .getByRole("tabpanel", { name: "Tables" })
        .getByRole("region", { name: "Edit table order_items" }),
    ).toBeVisible();

    await page.keyboard.press("Escape");
    await page.keyboard.press("ControlOrMeta+k");
    await search.fill("key columns");
    await search.press("Enter");
    await expect(page.locator('[data-table-node="users"] [data-column-row]')).toHaveCount(1);
  });

  test("focus mode and a Tables list search dim the tables they leave out", async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const users = page.locator('[data-table-node="users"]');
    const orders = page.locator('[data-table-node="orders"]');
    const products = page.locator('[data-table-node="products"]');
    await users.click({ position: { x: 60, y: 12 } });
    await page.keyboard.press("f");
    await expect(products).toHaveAttribute("data-dimmed", "");
    await expect(orders).not.toHaveAttribute("data-dimmed", "");
    await expect(users).not.toHaveAttribute("data-dimmed", "");
    await page.keyboard.press("f");
    await expect(products).not.toHaveAttribute("data-dimmed", "");

    await page.getByRole("searchbox", { name: "Search tables" }).fill("stock");
    await expect(products).not.toHaveAttribute("data-dimmed", "");
    await expect(users).toHaveAttribute("data-dimmed", "");
  });

  test("the canvas shows every column, keys only or names only, and labels lines", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    const usersRows = page.locator('[data-table-node="users"] [data-column-row]');
    const ordersRows = page.locator('[data-table-node="orders"] [data-column-row]');
    await expect(usersRows).toHaveCount(5);
    const openCanvasMenu = () => page.getByRole("button", { name: "More canvas options" }).click();
    await openCanvasMenu();
    await page.getByRole("menuitemradio", { name: "Keys only" }).click();
    await expect(usersRows).toHaveCount(1);
    await expect(ordersRows).toHaveCount(2);
    await openCanvasMenu();
    await page.getByRole("menuitemradio", { name: "Table names only" }).click();
    await expect(usersRows).toHaveCount(0);
    await openCanvasMenu();
    await page.getByRole("menuitemradio", { name: "Every column" }).click();
    await expect(usersRows).toHaveCount(5);

    await openCanvasMenu();
    await page.getByRole("menuitemradio", { name: "Kind (1:1, N:1)" }).click();
    await expect(page.locator('[data-line-label="orders.user_id->users.id"]')).toHaveText("N:1");
    await openCanvasMenu();
    await page.getByRole("menuitemradio", { name: "Constraint name" }).click();
    await expect(page.locator('[data-line-label="orders.user_id->users.id"]')).toHaveText(
      "orders_user_id_fkey",
    );
  });

  test("issue badges open the Issues panel; templates add common columns; locked tables stay put", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await page.getByRole("button", { name: "Toggle the issues panel" }).click();
    const issuesPanel = page.getByRole("complementary", { name: "Issues" });
    await expect(issuesPanel).toHaveCount(0);
    await page.locator('[data-issue-badge="reviews"]').click();
    await expect(issuesPanel).toBeVisible();

    const panel = page.getByRole("tabpanel", { name: "Tables" });
    await panel.getByRole("button", { name: /^categories/ }).click();
    await panel.getByRole("button", { name: "Templates for categories" }).click();
    await page.getByRole("menuitem", { name: /^Timestamps/ }).click();
    // Template columns get ids of their own, so the rows are found by name.
    for (const columnName of ["created_at", "updated_at"]) {
      await expect(
        page
          .locator('[data-table-node="categories"] [data-column-row]')
          .filter({ has: page.getByText(columnName, { exact: true }) }),
      ).toBeVisible();
    }

    const users = page.locator('[data-table-node="users"]');
    await users.click({ position: { x: 60, y: 30 }, button: "right" });
    await page
      .locator("[data-canvas-context-menu]")
      .getByRole("menuitem", { name: "Lock in place" })
      .click();
    await expect(users.locator("[data-lock-badge]")).toBeVisible();
    const before = await users.boundingBox();
    if (!before) {
      throw new Error("The users table is not on screen");
    }
    await page.mouse.move(before.x + 60, before.y + 30);
    await page.mouse.down();
    await page.mouse.move(before.x + 160, before.y + 90, { steps: 6 });
    await page.mouse.up();
    expect(await users.boundingBox()).toEqual(before);
    await page.keyboard.press("ArrowRight");
    expect(await users.boundingBox()).toEqual(before);
    await users.locator("[data-lock-badge]").click();
    await expect(users.locator("[data-lock-badge]")).toHaveCount(0);
  });

  test("the zoom level opens a zoom menu; an empty canvas shows first-run tips", async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop`);
    await page.locator("[data-zoom-level]").click();
    await page.getByRole("menuitem", { name: "200%" }).click();
    await expect(page.locator("[data-zoom-level]")).toContainText("200%");

    const tips = page.getByRole("region", { name: "Start your diagram" });
    await expect(tips).toHaveCount(0);
    await page.locator('[data-table-node="users"]').click({ position: { x: 60, y: 12 } });
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Delete");
    await expect(tips).toBeVisible();
    const axeResults = await new AxeBuilder({ page }).analyze();
    expect(axeResults.violations, JSON.stringify(axeResults.violations, null, 2)).toEqual([]);
    await tips.getByRole("button", { name: "Table", exact: true }).click();
    await expect(page.locator("[data-table-node]")).toHaveCount(1);
    await expect(tips).toHaveCount(0);
  });

  test("on a phone the canvas fills the screen and the panels open over it", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 760 });
    await page.goto(`${basePath}/d/online-shop`);
    const tabs = page.getByRole("tablist", { name: "Left panel" });
    await expect(tabs).toBeHidden();
    await page.getByRole("button", { name: "Toggle the left panel" }).click();
    await expect(tabs).toBeVisible();
    const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(pageWidth).toBeLessThanOrEqual(360);
  });
});
