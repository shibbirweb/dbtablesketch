// The server dashboard for keyboards and screen readers (DM-11.5): each card is one link named in
// one short sentence; Tab reaches each card's link, star and menu button in order with focus
// visible; the menu opens with Enter or Shift+F10 and works with the arrow keys; and axe finds no
// violations on the dashboard, its first-use state, its menus and its dialogs, in light and dark
// (as TH-04.4). Each test starts its own fresh server (server-fixture.ts).
import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";

import { setUpThroughApi } from "./account-steps";
import { cardGrid, cardOf, storeDiagram } from "./dashboard-pages";
import { expect, test } from "./server-fixture";

const colorSchemes = ["light", "dark"] as const;

/** Runs the steps in light, then dark. */
async function inBothThemes(page: Page, steps: () => Promise<void>) {
  for (const colorScheme of colorSchemes) {
    await page.emulateMedia({ colorScheme });
    await steps();
  }
}

/**
 * Runs axe with every default rule. An open menu sits outside the page's landmarks, as every popup
 * does, so with `isMenuOpen` the region rule checks the page without the menu while every other
 * rule checks the menu too.
 */
async function expectNoAxeViolations(
  page: Page,
  where: string,
  { isMenuOpen }: { isMenuOpen: boolean } = { isMenuOpen: false },
) {
  const menuWrapper = "[data-bits-floating-content-wrapper]";
  if (isMenuOpen) {
    await expect(page.getByRole("menu")).toBeVisible();
  } else {
    // A menu that is only closing sits outside a landmark and would be flagged.
    await expect(page.locator(menuWrapper)).toHaveCount(0);
  }
  const colorScheme = (await page.locator("html").getAttribute("class"))?.includes("dark")
    ? "dark"
    : "light";
  const violations = isMenuOpen
    ? [
        ...(await new AxeBuilder({ page }).disableRules("region").analyze()).violations,
        ...(await new AxeBuilder({ page }).withRules("region").exclude(menuWrapper).analyze())
          .violations,
      ]
    : (await new AxeBuilder({ page }).analyze()).violations;
  expect(violations, `${where} (${colorScheme}): ${JSON.stringify(violations, null, 2)}`).toEqual(
    [],
  );
}

/** The cards in the order the grid shows them. */
const cardsInOrder = (page: Page) => cardGrid(page).locator("[data-dashboard-diagram]");

/** The element has focus, shows a focus ring (an outline or a box shadow) and is not see-through. */
async function expectFocusedWithRing(element: Locator) {
  await expect(element).toBeFocused();
  await expect
    .poll(() =>
      element.evaluate((focusedElement) => {
        const style = getComputedStyle(focusedElement);
        const hasOutline = style.outlineStyle !== "none" && style.outlineWidth !== "0px";
        const hasBoxShadow = style.boxShadow !== "none";
        return { hasFocusRing: hasOutline || hasBoxShadow, opacity: style.opacity };
      }),
    )
    .toEqual({ hasFocusRing: true, opacity: "1" });
}

async function openCardMenu(page: Page, card: Locator) {
  await card.hover();
  await card.getByRole("button", { name: "Diagram actions" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
}

async function checkDialog(
  page: Page,
  card: Locator,
  menuItemName: string,
  dialogName: string | RegExp,
  where: string,
) {
  await openCardMenu(page, card);
  await page.getByRole("menuitem", { name: menuItemName, exact: true }).click();
  await expect(page.getByRole("dialog", { name: dialogName })).toBeVisible();
  await expectNoAxeViolations(page, where);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: dialogName })).toHaveCount(0);
}

test("DM-11.5 each card is one link with a short name", async ({ page }) => {
  await setUpThroughApi(page.request);
  const ordersId = await storeDiagram(page.request, {
    name: "orders",
    dialect: "mysql",
    tableCount: 7,
  });
  const notesId = await storeDiagram(page.request, { name: "notes", dialect: "postgresql" });

  await page.goto("/");
  const ordersLink = page.getByRole("link", {
    name: "orders, MySQL, 7 tables, private, edited just now",
  });
  await expect(ordersLink).toBeVisible();
  await expect(cardOf(page, ordersId).getByRole("link")).toHaveCount(1);
  await expect(cardOf(page, ordersId).getByRole("link")).toHaveAccessibleName(
    "orders, MySQL, 7 tables, private, edited just now",
  );

  await expect(cardOf(page, notesId).getByRole("link")).toHaveCount(1);
  await expect(cardOf(page, notesId).getByRole("link")).toHaveAccessibleName(
    "notes, PostgreSQL, empty diagram, private, edited just now",
  );
});

test("DM-11.5 Tab reaches each card's link, star and menu button in order with focus visible", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await storeDiagram(page.request, { name: "Billing", tableCount: 2 });
  await storeDiagram(page.request, { name: "Orders", tableCount: 1 });

  await page.goto("/");
  await expect(cardsInOrder(page)).toHaveCount(2);
  const firstCard = cardsInOrder(page).nth(0);
  const secondCard = cardsInOrder(page).nth(1);

  // The sort control is the last control before the grid.
  await page.getByRole("button", { name: /^Sort: / }).focus();

  await page.keyboard.press("Tab");
  await expectFocusedWithRing(firstCard.getByRole("link"));
  await page.keyboard.press("Tab");
  await expectFocusedWithRing(firstCard.getByRole("button", { name: "Add to favorites" }));
  await page.keyboard.press("Tab");
  await expectFocusedWithRing(firstCard.getByRole("button", { name: "Diagram actions" }));
  await page.keyboard.press("Tab");
  await expectFocusedWithRing(secondCard.getByRole("link"));
  await page.keyboard.press("Tab");
  await expectFocusedWithRing(secondCard.getByRole("button", { name: "Add to favorites" }));
  await page.keyboard.press("Tab");
  await expectFocusedWithRing(secondCard.getByRole("button", { name: "Diagram actions" }));
});

test("DM-11.5 the menu opens with Enter or Shift+F10 and works with the arrow keys", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const diagramId = await storeDiagram(page.request, { name: "Orders", tableCount: 3 });

  await page.goto("/");
  const card = cardOf(page, diagramId);
  const menuButton = card.getByRole("button", { name: "Diagram actions" });
  const menuItem = (itemName: string) =>
    page.getByRole("menuitem", { name: itemName, exact: true });

  await menuButton.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(menuItem("Open")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(menuItem("Edit")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(menuButton).toBeFocused();

  // Shift+F10 on the card's link opens the same menu, and Escape gives focus back to the link.
  const link = card.getByRole("link");
  await link.focus();
  await page.keyboard.press("Shift+F10");
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(menuItem("Open")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menuItem("Open in a new tab")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(link).toBeFocused();
  await expect(page).toHaveURL(/\/$/);
});

test("DM-11.5 axe finds no violations on the first-use state, the dashboard and its views", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await page.goto("/");
  await expect(page.locator("[data-dashboard-first-use]")).toContainText("No diagrams yet");
  await inBothThemes(page, async () => {
    await expectNoAxeViolations(page, "the first-use state");
  });

  const ordersId = await storeDiagram(page.request, {
    name: "orders",
    description: "Orders, their lines and the customers who placed them.",
    tableCount: 7,
  });
  await storeDiagram(page.request, { name: "billing", dialect: "postgresql" });
  const starred = await page.request.put(`/api/diagrams/${ordersId}/favorite`);
  expect(starred.status()).toBe(204);

  await page.reload();
  await expect(cardsInOrder(page)).toHaveCount(2);
  const showGroup = page.getByRole("group", { name: "Show" });
  await inBothThemes(page, async () => {
    await expectNoAxeViolations(page, "the dashboard with cards");
    await showGroup.getByRole("button", { name: "Favorites" }).click();
    await expect(cardsInOrder(page)).toHaveCount(1);
    await expectNoAxeViolations(page, "the Favorites view");
    await showGroup.getByRole("button", { name: "All diagrams" }).click();
    await expect(cardsInOrder(page)).toHaveCount(2);
  });
});

test("DM-11.5 axe finds no violations on the dashboard's menus and dialogs", async ({ page }) => {
  await setUpThroughApi(page.request);
  const ordersId = await storeDiagram(page.request, { name: "orders", tableCount: 7 });
  await storeDiagram(page.request, { name: "billing", dialect: "postgresql" });

  await page.goto("/");
  await expect(cardsInOrder(page)).toHaveCount(2);
  const card = cardOf(page, ordersId);
  await inBothThemes(page, async () => {
    await page.getByRole("button", { name: /^Sort: / }).click();
    await expectNoAxeViolations(page, "the sort menu", { isMenuOpen: true });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);

    await openCardMenu(page, card);
    await expectNoAxeViolations(page, "the card menu", { isMenuOpen: true });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);

    await checkDialog(page, card, "Edit", "Edit diagram", "the Edit dialog");
    await checkDialog(page, card, "Delete", 'Delete "orders"?', "the Delete question");
    await checkDialog(page, card, "Make a copy", "Make a copy", "the Make a copy dialog");
  });
});
