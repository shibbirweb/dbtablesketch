// Selection, clipboard, history and menus on the real canvas (01-canvas-editor.md, SE, CV-17.4,
// NV-09): what the behavior spec (canvas-behavior.spec.ts) does not check on both pages, such as
// the system clipboard, the Edit menu's undo names and the several-tables Inspector's list.
import { expect, test, type Page } from "@playwright/test";

import {
  boxOf,
  card,
  clickHeader,
  lines,
  openSample,
  selectedTables,
  tableCount,
  tableNames,
  uncoverLowerRightTables,
} from "./canvas-behavior-pages";
import { chooseMenuItem } from "./canvas-diagrams";

test.use({ viewport: { width: 1600, height: 1000 } });

const menu = (page: Page) => page.locator("[data-canvas-context-menu]");
const notifications = (page: Page) => page.getByRole("region", { name: /^Notifications/ });
const columnCount = async (page: Page) =>
  Number(/(\d+) columns/.exec(await tableCount(page).innerText())?.[1]);

async function openEditMenu(page: Page) {
  await page.getByRole("button", { name: "Edit", exact: true }).click();
}

test.describe("selection and editing on the real canvas", () => {
  test("SE-03.2 relationships to tables outside the copy are left out", async ({ page }) => {
    await openSample(page, "real");
    const linesBefore = await lines(page).count();
    await clickHeader(page, "users");
    await page.keyboard.press("ControlOrMeta+c");
    await page.keyboard.press("ControlOrMeta+v");
    await expect(tableNames(page).getByText("users_copy", { exact: true })).toBeVisible();
    await expect(lines(page)).toHaveCount(linesBefore);
  });

  test("SE-03.3 the clipboard holds DBML, and pasting our own copy back restores it exactly", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await openSample(page, "real");
    await clickHeader(page, "users");
    await page.keyboard.press("ControlOrMeta+c");
    await expect(notifications(page).getByText("Copied 1 item")).toBeVisible();
    const dbml = await page.evaluate(() => navigator.clipboard.readText());
    expect(dbml).toMatch(/Table "?users"? (\[[^\]]*\] )?\{/);
    expect(dbml).toContain("email");
    // Text pasted from elsewhere (a text editor) that is our DBML restores the exact copy.
    const columnsBefore = await columnCount(page);
    await page.evaluate((text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      document.body.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
      );
    }, dbml);
    await expect(tableNames(page).getByText("users_copy", { exact: true })).toBeVisible();
    expect(await columnCount(page)).toBe(
      columnsBefore + (await card(page, "users").locator("[data-column-row]").count()),
    );
    // Any other text pastes nothing (the import flow comes with IM-01).
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData("text/plain", "not a diagram");
      document.body.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
      );
    });
    await page.waitForTimeout(300);
    await expect(tableCount(page)).toContainText(/(^|\D)18 tables/);
  });

  test("SE-03.1 Ctrl/Cmd+X cuts: the tables go, one undo step, and paste brings copies back named as copies", async ({
    page,
  }) => {
    await openSample(page, "real");
    await uncoverLowerRightTables(page);
    await clickHeader(page, "reviews");
    await page.keyboard.press("ControlOrMeta+x");
    await expect(tableCount(page)).toContainText(/(^|\D)16 tables/);
    await page.keyboard.press("ControlOrMeta+v");
    await expect(tableCount(page)).toContainText(/(^|\D)17 tables/);
    // The paste is named as a copy, as the design preview names it (owner, 2026-12-02); it may be
    // outside the view, so the Tables list is read.
    await expect(
      page.getByTestId("tables-list").getByText("reviews_copy", { exact: true }),
    ).toHaveCount(1);
  });

  test("SE-04.1 every change (a move, an edit, an add, a paste, a delete) can be undone with Ctrl/Cmd+Z and redone with Ctrl/Cmd+Shift+Z", async ({
    page,
  }) => {
    await openSample(page, "real");
    const changes: [string, () => Promise<void>][] = [
      [
        "move",
        async () => {
          await clickHeader(page, "users");
          await page.keyboard.press("ArrowDown");
        },
      ],
      [
        "edit",
        async () => {
          await clickHeader(page, "users");
          await page.getByRole("tab", { name: "Inspector" }).click();
          const nameField = page
            .getByRole("region", { name: "Table settings" })
            .getByRole("textbox", { name: "Name" });
          await nameField.fill("people");
          await nameField.press("Enter");
          await expect(page.getByRole("heading", { name: "people" })).toBeVisible();
        },
      ],
      [
        "add",
        async () => {
          const users = await boxOf(card(page, "users"));
          await page.keyboard.press("t");
          await page.mouse.click(users.x + 20, users.y - 160);
        },
      ],
      [
        "paste",
        async () => {
          await clickHeader(page, "orders");
          await page.keyboard.press("ControlOrMeta+c");
          await page.keyboard.press("ControlOrMeta+v");
        },
      ],
      [
        "delete",
        async () => {
          await clickHeader(page, "orders");
          await page.keyboard.press("Delete");
        },
      ],
    ];
    // What a change shows: the table count, where users is and every drawn table's name.
    const shown = async () =>
      JSON.stringify([
        await tableCount(page).innerText(),
        await boxOf(card(page, "users")),
        (await tableNames(page).allInnerTexts()).sort(),
      ]);
    for (const [name, change] of changes) {
      const before = await shown();
      await change();
      await page.waitForTimeout(300);
      const after = await shown();
      expect(after !== before, `${name} changed something`).toBe(true);
      await page.keyboard.press("Escape");
      await page.locator("body").press("ControlOrMeta+z");
      await expect.poll(shown, { message: `${name} undone` }).toBe(before);
      await page.locator("body").press("ControlOrMeta+Shift+z");
      await expect.poll(shown, { message: `${name} redone` }).toBe(after);
    }
  });

  test("SE-04.2 a drag is one undo step, and so is a run of arrow-key nudges", async ({ page }) => {
    await openSample(page, "real");
    const before = await boxOf(card(page, "users"));
    await page.mouse.move(before.x + 40, before.y + 12);
    await page.mouse.down();
    await page.mouse.move(before.x + 140, before.y + 52, { steps: 10 });
    await page.mouse.up();
    await expect
      .poll(async () => (await boxOf(card(page, "users"))).x)
      .toBeGreaterThan(before.x + 50);
    const dragged = await boxOf(card(page, "users"));
    for (let press = 0; press < 5; press++) {
      await page.keyboard.press("ArrowRight");
    }
    // Five presses of one grid step (12) each, once they have all landed.
    await expect
      .poll(async () => (await boxOf(card(page, "users"))).x)
      .toBeGreaterThan(dragged.x + 55);
    const nudged = await boxOf(card(page, "users"));
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(async () => (await boxOf(card(page, "users"))).x).toBeLessThan(nudged.x - 50);
    await page.keyboard.press("ControlOrMeta+z");
    await expect
      .poll(async () => JSON.stringify(await boxOf(card(page, "users"))))
      .toBe(JSON.stringify(before));
  });

  test("SE-04.3 the Edit menu names the next undo and redo in the design preview's words", async ({
    page,
  }) => {
    await openSample(page, "real");
    await clickHeader(page, "users");
    await page.keyboard.press("ArrowDown");
    await openEditMenu(page);
    await expect(page.getByRole("menuitem", { name: /^Undo Table users moved/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("ControlOrMeta+z");
    await openEditMenu(page);
    await expect(page.getByRole("menuitem", { name: /^Redo Table users moved/ })).toBeVisible();
  });

  test("SE-04.4 undo and redo say what changed, each with the opposite action as its button", async ({
    page,
  }) => {
    await openSample(page, "real");
    await clickHeader(page, "users");
    await page.keyboard.press("ControlOrMeta+d");
    await expect(tableNames(page).getByText("users_copy", { exact: true })).toBeVisible();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(notifications(page).getByText("Undone: Duplicated 1 item")).toBeVisible();
    await notifications(page).getByRole("button", { name: "Redo" }).click();
    await expect(notifications(page).getByText("Redone: Duplicated 1 item")).toBeVisible();
    await expect(tableNames(page).getByText("users_copy", { exact: true })).toBeVisible();
    await notifications(page).getByRole("button", { name: "Undo" }).click();
    await expect(tableNames(page).getByText("users_copy", { exact: true })).toHaveCount(0);
  });

  test("SE-05.2 the canvas menu adds a table where it was right-clicked and pastes once something is copied", async ({
    page,
  }) => {
    await openSample(page, "real");
    const users = await boxOf(card(page, "users"));
    await page.mouse.click(users.x + 40, users.y - 160, { button: "right" });
    await expect(menu(page).getByRole("menuitem", { name: /^Paste/ })).toBeDisabled();
    await menu(page)
      .getByRole("menuitem", { name: /^Add a table here/ })
      .click();
    await expect(tableCount(page)).toContainText(/(^|\D)18 tables/);
    await clickHeader(page, "users");
    await page.keyboard.press("ControlOrMeta+c");
    await page.mouse.click(users.x + 400, users.y - 160, { button: "right" });
    await menu(page)
      .getByRole("menuitem", { name: /^Paste/ })
      .click();
    await expect(tableNames(page).getByText("users_copy", { exact: true })).toBeVisible();
  });

  test("SE-05.3 a menu item runs the same command as its shortcut and the menu bar", async ({
    page,
  }) => {
    await openSample(page, "real");
    await card(page, "orders").locator("[data-column-row]").first().click({ button: "right" });
    await menu(page).getByRole("menuitem", { name: /^Copy/ }).click();
    await expect(notifications(page).getByText("Copied 1 item")).toBeVisible();
    // The copy is the one Edit > Paste pastes.
    await chooseMenuItem(page, "Edit", "Paste");
    await expect(tableNames(page).getByText("orders_copy", { exact: true })).toBeVisible();
    await card(page, "users").locator("[data-column-row]").first().click({ button: "right" });
    await menu(page)
      .getByRole("menuitem", { name: /^Delete/ })
      .click();
    await expect(card(page, "users")).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(card(page, "users")).toHaveCount(1);
  });

  test("SE-05.4 menus show their shortcuts, work by keyboard, and a line's menu reverses its flow", async ({
    page,
  }) => {
    await openSample(page, "real");
    await card(page, "users").locator("[data-column-row]").first().click({ button: "right" });
    await expect(menu(page).getByRole("menuitem", { name: /^Copy/ })).toContainText(/C$/);
    await expect(menu(page).getByRole("menuitem", { name: /^Duplicate/ })).toContainText(/D$/);
    // Arrow keys and Enter: Rename is first and opens the name in the Tables list.
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(menu(page)).toHaveCount(0);
    await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeFocused();
    await page.keyboard.press("Escape");

    const line = page.locator('[data-relationship-hit-area="orders.user_id->users.id"]');
    const box = await boxOf(line);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: "right" });
    await menu(page)
      .getByRole("menuitem", { name: /^Reverse the flow/ })
      .click();
    await expect(
      page.locator('[data-relationship-edge="orders.user_id->users.id"] .relationship-line'),
    ).toHaveClass(/relationship-flow-reversed/);
  });

  test("SE-06.2 the several-tables Inspector lists the tables, locates each one, and deletes them as one undo step", async ({
    page,
  }) => {
    await openSample(page, "real");
    await uncoverLowerRightTables(page);
    await clickHeader(page, "users");
    await clickHeader(page, "orders", ["Shift"]);
    await clickHeader(page, "products", ["Shift"]);
    const inspector = selectedTables(page);
    await expect(inspector.getByRole("heading")).toHaveText("3 tables selected");
    await expect(inspector.getByRole("group", { name: "Arrange" })).toBeVisible();
    await inspector.getByRole("button", { name: "Locate orders on the canvas" }).click();
    await expect(card(page, "orders")).toHaveClass(/ring-2/);
    await expect(card(page, "users")).not.toHaveClass(/ring-2/);
    await clickHeader(page, "users", ["Shift"]);
    await clickHeader(page, "products", ["Shift"]);
    await selectedTables(page).getByRole("button", { name: "Delete 3 tables" }).click();
    await expect(tableCount(page)).toContainText(/(^|\D)14 tables/);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(tableCount(page)).toContainText(/(^|\D)17 tables/);
  });

  test("SE-06.1 with several tables selected the Inspector shows their count and the bulk actions", async ({
    page,
  }) => {
    await openSample(page, "real");
    await clickHeader(page, "users");
    await clickHeader(page, "orders", ["Shift"]);
    const inspector = selectedTables(page);
    await expect(inspector.getByRole("heading")).toHaveText("2 tables selected");
    await expect(inspector.getByRole("button", { name: "Align left edges" })).toBeEnabled();
    // Spreading evenly needs three tables.
    await expect(inspector.getByRole("button", { name: "Equal gaps across" })).toBeDisabled();
    await expect(inspector.getByRole("button", { name: "Delete 2 tables" })).toBeVisible();
  });

  test("CV-17.4 the zoom level opens the zoom steps, Fit to view and Zoom to selection; Ctrl/Cmd+0 sets 100%", async ({
    page,
  }) => {
    await openSample(page, "real");
    const zoomLevel = page.getByTestId("zoom-level");
    await zoomLevel.click();
    for (const step of ["50%", "75%", "100%", "150%", "200%", "Fit to view", "Zoom to selection"]) {
      await expect(page.getByRole("menuitem", { name: new RegExp(`^${step}`) })).toBeVisible();
    }
    await page.getByRole("menuitem", { name: /^50%/ }).click();
    await expect(zoomLevel).toContainText("50%");
    await page.keyboard.press("ControlOrMeta+0");
    await expect(zoomLevel).toContainText("100%");
  });

  test("SE-08.2 the zoom menu and a table's menu zoom to the selection, like Fit to view", async ({
    page,
  }) => {
    await openSample(page, "real");
    await uncoverLowerRightTables(page);
    const zoomLevel = page.getByTestId("zoom-level");
    await clickHeader(page, "payments");
    await zoomLevel.click();
    await page.getByRole("menuitem", { name: "50%", exact: true }).click();
    await zoomLevel.click();
    await page.getByRole("menuitem", { name: /^Zoom to selection/ }).click();
    await expect(zoomLevel).toContainText("100%");
    await expect(card(page, "payments")).toBeInViewport();
    await page.keyboard.press("ControlOrMeta+-");
    await page.keyboard.press("-");
    await card(page, "payments").locator("[data-column-row]").first().click({ button: "right" });
    await menu(page)
      .getByRole("menuitem", { name: /^Zoom to it/ })
      .click();
    await expect(zoomLevel).toContainText("100%");
  });

  test("NV-09.1 canvas keys do nothing while typing in a field", async ({ page }) => {
    await openSample(page, "real");
    await clickHeader(page, "users");
    const search = page.getByRole("searchbox", { name: "Search tables" });
    await search.fill("users");
    await search.press("ControlOrMeta+a");
    await search.press("Delete");
    await search.press("ArrowLeft");
    await expect(search).toHaveValue("");
    await expect(selectedTables(page)).toHaveCount(0);
    await expect(card(page, "users")).toHaveCount(1);
  });
});
