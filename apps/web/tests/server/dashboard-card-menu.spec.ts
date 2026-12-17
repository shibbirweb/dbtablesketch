// The server dashboard's card menu and Delete (DM-11.3, DM-01.5): Open, Open in a new tab, Edit,
// Make a copy and Delete from the menu button and a right-click on the card; Delete asks first,
// Cancel keeps the card, and a failed delete keeps it with the reason in a toast. Each test starts
// its own fresh server (server-fixture.ts) and sets up its diagrams through the API.
import type { Locator, Page } from "@playwright/test";

import { setUpThroughApi } from "./account-steps";
import { cardOf, expectCardNames, goBackThroughTheLogo, storeDiagram } from "./dashboard-pages";
import { expect, test } from "./server-fixture";

const menuItemNames = ["Open", "Open in a new tab", "Edit", "Make a copy", "Delete"];

async function openCardMenu(page: Page, card: Locator): Promise<void> {
  await card.hover();
  await card.getByRole("button", { name: "Diagram actions" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
}

test("DM-11.3 the card menu holds Open, Open in a new tab, Edit, Make a copy and Delete, from the button and a right-click", async ({
  page,
  context,
  server,
}) => {
  await setUpThroughApi(page.request);
  const diagramId = await storeDiagram(page.request, { name: "Orders" });

  await page.goto("/");
  const card = cardOf(page, diagramId);

  await openCardMenu(page, card);
  await expect(page.getByRole("menuitem")).toHaveText(menuItemNames);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  // The right-click shows the same menu, at the pointer, and never opens the diagram.
  await card.locator("[data-diagram-thumbnail]").click({ button: "right" });
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(page.getByRole("menuitem")).toHaveText(menuItemNames);
  await expect(page).toHaveURL(`${server.origin}/`);

  await page.getByRole("menuitem", { name: "Open", exact: true }).click();
  await expect(page).toHaveURL(`${server.origin}/d/${diagramId}`);
  await goBackThroughTheLogo(page);

  await openCardMenu(page, cardOf(page, diagramId));
  const newPageOpened = context.waitForEvent("page");
  await page.getByRole("menuitem", { name: "Open in a new tab" }).click();
  const newPage = await newPageOpened;
  await expect(newPage).toHaveURL(`${server.origin}/d/${diagramId}`);
  await expect(page).toHaveURL(`${server.origin}/`);
  await newPage.close();
});

test("DM-01.5 Delete asks first, Cancel keeps the card, Delete removes it, and a failed delete keeps it with a toast", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const ordersId = await storeDiagram(page.request, { name: "Orders" });
  await storeDiagram(page.request, { name: "Billing" });

  await page.goto("/");
  await expectCardNames(page, ["Billing", "Orders"]);
  const ordersCard = cardOf(page, ordersId);
  const deleteQuestion = page.getByRole("dialog", { name: 'Delete "Orders"?' });

  await openCardMenu(page, ordersCard);
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(deleteQuestion).toBeVisible();
  await expect(deleteQuestion).toContainText("This cannot be undone.");
  await deleteQuestion.getByRole("button", { name: "Cancel" }).click();
  await expect(deleteQuestion).toHaveCount(0);
  await expectCardNames(page, ["Billing", "Orders"]);

  // The server refuses: the card stays and a toast says why.
  const deletePath = `**/api/diagrams/${ordersId}`;
  await page.route(deletePath, (route) => {
    if (route.request().method() !== "DELETE") {
      return route.fallback();
    }
    return route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "internal", message: "Something went wrong" } }),
    });
  });
  await openCardMenu(page, ordersCard);
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await deleteQuestion.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Could not delete the diagram")).toBeVisible();
  await expect(deleteQuestion).toHaveCount(0);
  await expectCardNames(page, ["Billing", "Orders"]);

  await page.unroute(deletePath);
  await openCardMenu(page, ordersCard);
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await deleteQuestion.getByRole("button", { name: "Delete" }).click();
  await expect(deleteQuestion).toHaveCount(0);
  await expectCardNames(page, ["Billing"]);

  // The server deleted it, so a reload does not bring it back.
  await page.reload();
  await expectCardNames(page, ["Billing"]);
});
