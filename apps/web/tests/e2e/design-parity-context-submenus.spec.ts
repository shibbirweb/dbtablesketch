// The submenus of the right-click menus match the design preview pixel for pixel (CV-19.4): a
// table's Move to group and Color submenus and several tables' Arrange submenu, on the online
// shop, light and dark. The real Color submenu offers more colors than the preview's 6 (D5, an
// accepted difference), so each of the preview's colors is compared as its own item.
import { expect, test } from "@playwright/test";

import {
  type CanvasSide,
  type Comparison,
  comparisonLevels,
  compareElements,
  expectNoDifferences,
  headerPoint,
  openBoth,
  parityPageOptions,
  previewTableRect,
  screenPoint,
  themes,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

const contextMenu = "[data-canvas-context-menu]";
const submenu = '[data-slot="dropdown-menu-sub-content"]';
/** The preview's table colors, which the real Color submenu offers too. */
const sharedColors = ["Blue", "Teal", "Amber", "Rose", "Violet", "Green"];

/** Hovers a submenu's item in the open right-click menu and waits for the submenu. */
async function openSubmenu(side: CanvasSide, name: string) {
  await side.page.locator(contextMenu).getByRole("menuitem", { name, exact: true }).hover();
  await expect(side.page.locator(submenu)).toBeVisible();
  await side.page.waitForTimeout(300);
}

async function closeMenu(side: CanvasSide) {
  await side.page.keyboard.press("Escape");
  await side.page.keyboard.press("Escape");
  await expect(side.page.locator(contextMenu)).toHaveCount(0);
}

for (const theme of themes) {
  test(`CV-19.4 the Move to group, Arrange and Color submenus of the right-click menus match the design preview in the ${theme} theme`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { preview, real, close } = await openBoth(
      browser,
      "online-shop",
      theme,
      comparisonLevels[0]!,
    );
    const both = [preview, real];
    const comparisons: Comparison[] = [];
    const usersRect = await previewTableRect(preview, "users");
    const openTableMenu = async (side: CanvasSide) => {
      const at = screenPoint(side, { x: usersRect.x + 60, y: usersRect.y + 48 });
      await side.page.mouse.click(at.x, at.y, { button: "right" });
      await expect(side.page.locator(contextMenu)).toBeVisible();
    };

    // A table's Move to group submenu.
    for (const side of both) {
      await openTableMenu(side);
      await openSubmenu(side, "Move to group");
    }
    comparisons.push(
      await compareElements(testInfo, preview, real, "Move to group submenu", submenu, submenu),
    );
    for (const side of both) {
      await closeMenu(side);
    }

    // A table's Color submenu: each color both offer, as its own item (D5).
    for (const side of both) {
      await openTableMenu(side);
      await openSubmenu(side, "Color");
    }
    await expect(preview.page.locator(submenu).getByRole("menuitem")).toHaveCount(
      sharedColors.length,
    );
    for (const color of sharedColors) {
      const item = `${submenu} >> role=menuitem[name="${color}"s]`;
      comparisons.push(
        await compareElements(testInfo, preview, real, `Color submenu ${color}`, item, item),
      );
    }
    for (const side of both) {
      await closeMenu(side);
    }

    // Several tables' Arrange submenu.
    for (const side of both) {
      const orders = await headerPoint(side, "orders");
      const orderItems = await headerPoint(side, "order_items");
      await side.page.mouse.click(orders.x, orders.y);
      await side.page.keyboard.down("Shift");
      await side.page.mouse.click(orderItems.x, orderItems.y);
      await side.page.keyboard.up("Shift");
      await side.page.mouse.click(orderItems.x, orderItems.y, { button: "right" });
      await expect(side.page.locator(contextMenu)).toBeVisible();
      await openSubmenu(side, "Arrange");
    }
    comparisons.push(
      await compareElements(testInfo, preview, real, "Arrange submenu", submenu, submenu),
    );
    expectNoDifferences(comparisons);
    await close();
  });
}
