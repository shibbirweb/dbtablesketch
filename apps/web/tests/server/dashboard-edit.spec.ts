// The server dashboard's Edit (DM-08.1 to DM-08.5): the card menu's Edit saves the name and
// description and the card shows them without a reload; a diagram changed elsewhere is refused
// with a message; a blank name keeps Save disabled; a long name is cut with an ellipsis and a
// tooltip on the card and in the editor's top bar; the description shows at most two lines with a
// tooltip, and nothing when empty. Each test starts its own fresh server (server-fixture.ts) and
// sets up its diagrams through the API.
import type { Locator, Page } from "@playwright/test";

import { setUpThroughApi } from "./account-steps";
import { cardOf, countListRequests, storeDiagram } from "./dashboard-pages";
import { expect, test } from "./server-fixture";

const editDialog = (page: Page) => page.getByRole("dialog", { name: "Edit diagram" });
const cutTextTooltip = (page: Page) => page.locator("[data-cut-text-tooltip]");

async function openEdit(page: Page, card: Locator): Promise<void> {
  await card.hover();
  await card.getByRole("button", { name: "Diagram actions" }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await expect(editDialog(page)).toBeVisible();
}

/** Whether the element's text is wider than its box, so it is cut. */
function isCutAcross(element: Locator): Promise<boolean> {
  return element.evaluate((node) => node.scrollWidth > node.clientWidth);
}

test("DM-08.1 Edit changes the name and description, and the card shows them without a reload", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const diagramId = await storeDiagram(page.request, {
    name: "Orders",
    description: "Customer orders",
  });

  await page.goto("/");
  const card = cardOf(page, diagramId);
  await expect(card.locator("[data-diagram-name]")).toHaveText("Orders");

  await openEdit(page, card);
  const dialog = editDialog(page);
  await expect(dialog.getByLabel("Name")).toHaveValue("Orders");
  await expect(dialog.getByLabel("Description")).toHaveValue("Customer orders");
  await dialog.getByLabel("Name").fill("Sales");
  await dialog.getByLabel("Description").fill("Orders, invoices and refunds");

  const listRequests = countListRequests(page);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card.locator("[data-diagram-name]")).toHaveText("Sales");
  await expect(card.locator("[data-diagram-description]")).toHaveText(
    "Orders, invoices and refunds",
  );
  expect(listRequests()).toBe(0);

  await page.reload();
  await expect(cardOf(page, diagramId).locator("[data-diagram-name]")).toHaveText("Sales");
  await expect(cardOf(page, diagramId).locator("[data-diagram-description]")).toHaveText(
    "Orders, invoices and refunds",
  );

  await cardOf(page, diagramId).locator("[data-diagram-name]").click();
  await expect(page.getByTestId("editor-title")).toHaveText("Sales");
});

test("DM-08.2 a diagram changed elsewhere is refused with a message and nothing is saved", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const diagramId = await storeDiagram(page.request, { name: "Orders" });

  await page.goto("/");
  const card = cardOf(page, diagramId);
  await expect(card.locator("[data-diagram-name]")).toHaveText("Orders");

  // Another tab saves the diagram after the dashboard listed it.
  const stored = await page.request.get(`/api/diagrams/${diagramId}`);
  expect(stored.status()).toBe(200);
  const { revision, document } = (await stored.json()) as {
    revision: number;
    document: Record<string, unknown>;
  };
  const changed = await page.request.put(`/api/diagrams/${diagramId}?base_revision=${revision}`, {
    data: JSON.stringify({ ...document, name: "Changed elsewhere" }),
    headers: { "Content-Type": "application/json" },
  });
  expect(changed.status()).toBe(200);

  await openEdit(page, card);
  const dialog = editDialog(page);
  await dialog.getByLabel("Name").fill("Edited here");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(
    "This diagram was changed elsewhere. Reload the dashboard and try again.",
  );
  await expect(dialog).toBeVisible();

  await page.reload();
  await expect(cardOf(page, diagramId).locator("[data-diagram-name]")).toHaveText(
    "Changed elsewhere",
  );
});

test("DM-08.3 a blank name keeps Save disabled with a message", async ({ page }) => {
  await setUpThroughApi(page.request);
  const diagramId = await storeDiagram(page.request, { name: "Orders" });

  await page.goto("/");
  await openEdit(page, cardOf(page, diagramId));
  const dialog = editDialog(page);
  const nameField = dialog.getByLabel("Name");
  const saveButton = dialog.getByRole("button", { name: "Save" });
  const nameProblem = dialog.locator("[data-name-problem]");

  await expect(saveButton).toBeEnabled();
  await expect(nameProblem).toHaveCount(0);

  await nameField.fill("");
  await nameField.pressSequentially("   ");
  await expect(saveButton).toBeDisabled();
  await expect(nameProblem).toHaveText("A diagram needs a name.");
  await expect(nameField).toHaveAttribute("aria-invalid", "true");

  await nameField.fill("Sales");
  await expect(saveButton).toBeEnabled();
  await expect(nameProblem).toHaveCount(0);
});

test("DM-08.4 a long name is cut with an ellipsis, with the full name in a tooltip, on the card and in the top bar", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const longName = Array.from({ length: 12 }, (_, index) => `segment${index}`)
    .join("_")
    .padEnd(120, "x")
    .slice(0, 120);
  expect(longName).toHaveLength(120);
  const diagramId = await storeDiagram(page.request, { name: longName });

  await page.goto("/");
  const cardName = cardOf(page, diagramId).locator("[data-diagram-name]");
  await expect(cardName).toHaveText(longName);
  expect(await isCutAcross(cardName)).toBe(true);
  await expect(cardName).toHaveCSS("text-overflow", "ellipsis");
  await cardName.hover();
  await expect(cutTextTooltip(page)).toBeVisible();
  await expect(cutTextTooltip(page)).toHaveText(longName);

  await cardName.click();
  const editorTitle = page.getByTestId("editor-title");
  await expect(editorTitle).toHaveText(longName);
  expect(await isCutAcross(editorTitle)).toBe(true);
  await expect(editorTitle).toHaveCSS("text-overflow", "ellipsis");
  await editorTitle.hover();
  await expect(cutTextTooltip(page)).toBeVisible();
  await expect(cutTextTooltip(page)).toHaveText(longName);
});

test("DM-08.5 the description shows at most two lines with a tooltip, and nothing when empty", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const longDescription = Array.from(
    { length: 12 },
    (_, index) => `Orders, invoices and refunds for region ${index + 1}.`,
  ).join(" ");
  const describedId = await storeDiagram(page.request, {
    name: "Sales",
    description: longDescription,
  });
  const plainId = await storeDiagram(page.request, { name: "Billing" });

  await page.goto("/");
  const description = cardOf(page, describedId).locator("[data-diagram-description]");
  await expect(description).toHaveText(longDescription);
  const { height, lineHeight, isCut } = await description.evaluate((node) => ({
    height: node.getBoundingClientRect().height,
    lineHeight: Number.parseFloat(getComputedStyle(node).lineHeight),
    isCut: node.scrollHeight > node.clientHeight,
  }));
  expect(height).toBeLessThanOrEqual(2 * lineHeight + 1);
  expect(height).toBeGreaterThan(lineHeight);
  expect(isCut).toBe(true);
  await description.hover();
  await expect(cutTextTooltip(page)).toBeVisible();
  await expect(cutTextTooltip(page)).toHaveText(longDescription);

  // No description: no element, and the dialect line follows the name directly.
  const plainCard = cardOf(page, plainId);
  await expect(plainCard.locator("[data-diagram-name]")).toHaveText("Billing");
  await expect(plainCard.locator("[data-diagram-description]")).toHaveCount(0);
  const nextHoldsDialect = await plainCard
    .locator("[data-diagram-name]")
    .evaluate((node) => node.nextElementSibling?.querySelector("[data-diagram-dialect]") !== null);
  expect(nextHoldsDialect).toBe(true);
});
