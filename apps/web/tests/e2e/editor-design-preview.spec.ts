import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";

// The editor's design preview on sample data: the layout, panels, menus and theme choice. The
// acceptance tests for NV-01, NV-02, NV-05 and TH-01 come with the real editor in Phase 1.
test.describe("editor design preview", () => {
  test("a diagram on the list opens in the editor with its tables", async ({ page }) => {
    await page.goto(`${basePath}/`);
    await page.getByRole("link", { name: /Online shop/ }).click();
    await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
    await expect(page.locator("[data-table-node]")).toHaveCount(6);
    await expect(
      page.getByRole("button", { name: "Table users, 5 columns, 1 relationship" }),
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
      /Table users, 5 columns, 2 relationships/,
    );
    await expect(page.getByRole("button", { name: /Link to users.id/ })).toHaveCount(0);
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
    await expect(page.locator('[data-table-node="users"]')).toHaveAccessibleName(
      /0 relationships$/,
    );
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
    const zoomLevel = page.getByRole("button", { name: /zoom, reset to 100%/ });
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
    await expect(page.getByRole("button", { name: /zoom, reset to 100%/ })).toContainText("10%");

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
    await page.goto(`${basePath}/d/online-shop`);
    const note = page.locator("[data-note-node]");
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
    await issues.getByRole("button", { name: "Add an id primary key" }).click();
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
