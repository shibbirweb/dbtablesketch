// Make a copy on the server build (DM-11.4, DM-11.6): from a card's menu the copy is a new server
// diagram named "Copy of <name>" with new ids, and the dashboard shows it and stays; from the
// editor's File menu the copy opens. Either can instead add the diagram into another of the
// user's diagrams, with import's name clash choices (IM-03: a kept clash gets the `_copy` name,
// Override replaces the table), saved as one new revision. Each test starts its own fresh server
// (server-fixture.ts) and sets up its diagrams through the API.
import type { Locator, Page } from "@playwright/test";

import { setUpThroughApi } from "./account-steps";
import { cardGrid, cardOf, goBackThroughTheLogo, storeDiagram } from "./dashboard-pages";
import { expect, test } from "./server-fixture";

type CopiedDocument = {
  name: string;
  description: string;
  schema: { tables: { id: string; name: string }[] };
};

const makeCopyDialog = (page: Page) => page.getByRole("dialog", { name: "Make a copy" });

/** The diagram the server holds now, with its revision, through the API. */
async function storedCopy(
  page: Page,
  diagramId: string,
): Promise<{ revision: number; document: CopiedDocument }> {
  const answer = await page.request.get(`/api/diagrams/${diagramId}`);
  expect(answer.status()).toBe(200);
  return (await answer.json()) as { revision: number; document: CopiedDocument };
}

const tableNames = (document: CopiedDocument) =>
  document.schema.tables.map((table) => table.name).sort();

const tableIds = (document: CopiedDocument) => document.schema.tables.map((table) => table.id);

/** The card whose name is exactly the given name. */
const cardNamed = (page: Page, diagramName: string) =>
  cardGrid(page)
    .locator("[data-dashboard-diagram]")
    .filter({
      has: page.locator("[data-diagram-name]").getByText(diagramName, { exact: true }),
    });

async function openMakeCopyFromCard(page: Page, card: Locator): Promise<void> {
  await card.hover();
  await card.getByRole("button", { name: "Diagram actions" }).click();
  await page.getByRole("menuitem", { name: "Make a copy" }).click();
  await expect(makeCopyDialog(page)).toBeVisible();
}

async function openMakeCopyInEditor(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: /^Make a copy/ }).click();
  await expect(makeCopyDialog(page)).toBeVisible();
}

/** In the open dialog: Add to a saved diagram, the diagram and the clash choice, then Make a copy. */
async function addIntoDiagram(
  page: Page,
  diagramId: string,
  clashChoice: "Keep both" | "Override existing",
): Promise<void> {
  const dialog = makeCopyDialog(page);
  await dialog.getByText("Add to a saved diagram", { exact: true }).click();
  await dialog.getByLabel("Diagram", { exact: true }).selectOption(diagramId);
  await dialog.getByText(clashChoice, { exact: true }).click();
  await dialog.getByRole("button", { name: "Make a copy" }).click();
  await expect(dialog).toBeHidden();
}

test("DM-11.4 Make a copy on a card makes a new server diagram and the dashboard stays", async ({
  page,
  server,
}) => {
  await setUpThroughApi(page.request);
  const ordersId = await storeDiagram(page.request, {
    name: "Orders",
    description: "Orders and invoices",
    tableCount: 3,
  });
  const ordersBefore = await storedCopy(page, ordersId);

  await page.goto("/");
  await openMakeCopyFromCard(page, cardOf(page, ordersId));
  const dialog = makeCopyDialog(page);
  await expect(dialog.getByRole("radio", { name: /^A new diagram/ })).toBeChecked();
  await dialog.getByRole("button", { name: "Make a copy" }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByText("Copy made and saved", { exact: true })).toBeVisible();
  const copyCard = cardNamed(page, "Copy of Orders");
  await expect(copyCard).toContainText("3 tables");
  await expect(page).toHaveURL(`${server.origin}/`);

  const copyId = await copyCard.getAttribute("data-dashboard-diagram");
  expect(copyId).not.toBeNull();
  expect(copyId).not.toBe(ordersId);
  const copy = await storedCopy(page, copyId ?? "");
  expect(copy.document.name).toBe("Copy of Orders");
  expect(copy.document.description).toBe("Orders and invoices");
  expect(tableNames(copy.document)).toEqual(tableNames(ordersBefore.document));
  for (const tableId of tableIds(ordersBefore.document)) {
    expect(tableIds(copy.document)).not.toContain(tableId);
  }

  // The source is as it was.
  expect(await storedCopy(page, ordersId)).toEqual(ordersBefore);
});

test("DM-11.4 File > Make a copy in the editor on the server build opens the copy", async ({
  page,
  server,
}) => {
  await setUpThroughApi(page.request);
  const ordersId = await storeDiagram(page.request, { name: "Orders", tableCount: 2 });

  await page.goto("/");
  await cardOf(page, ordersId).getByRole("link").click();
  await expect(page).toHaveURL(`${server.origin}/d/${ordersId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Orders");

  await openMakeCopyInEditor(page);
  await makeCopyDialog(page).getByRole("button", { name: "Make a copy" }).click();

  await expect(page.getByTestId("editor-title")).toHaveText("Copy of Orders");
  await expect(page).toHaveURL(new RegExp(`/d/(?!${ordersId}$)[0-9a-f-]+$`));
  const copyId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  expect((await storedCopy(page, copyId)).document.name).toBe("Copy of Orders");

  await goBackThroughTheLogo(page);
  await expect(cardOf(page, ordersId)).toBeVisible();
  await expect(cardOf(page, copyId)).toContainText("Copy of Orders");
  await expect(cardGrid(page).locator("[data-dashboard-diagram]")).toHaveCount(2);
});

test("DM-11.6 Make a copy into another server diagram, keep both and override, as one new revision", async ({
  page,
  server,
}) => {
  await setUpThroughApi(page.request);
  const ordersId = await storeDiagram(page.request, { name: "Orders", tableCount: 2 });
  const billingId = await storeDiagram(page.request, { name: "Billing", tableCount: 1 });
  const billingBefore = await storedCopy(page, billingId);
  const ordersBefore = await storedCopy(page, ordersId);

  await page.goto("/");
  await openMakeCopyFromCard(page, cardOf(page, ordersId));
  // The card's own diagram is never offered as the place to copy into.
  await makeCopyDialog(page).getByText("Add to a saved diagram", { exact: true }).click();
  await expect(
    makeCopyDialog(page).getByLabel("Diagram", { exact: true }).locator("option"),
  ).toHaveText(["Billing (1 table)"]);
  await addIntoDiagram(page, billingId, "Keep both");

  await expect(page.getByText("Added to Billing", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(`${server.origin}/`);
  await expect(cardOf(page, billingId)).toContainText("3 tables");
  const billingKept = await storedCopy(page, billingId);
  expect(billingKept.revision).toBe(billingBefore.revision + 1);
  // Billing's own table stays, and the copied clash takes the `_copy` name (IM-03).
  expect(tableNames(billingKept.document)).toEqual(["table_1", "table_1_copy", "table_2"]);
  expect(tableIds(billingKept.document)).toContain(tableIds(billingBefore.document)[0]);
  for (const tableId of tableIds(ordersBefore.document)) {
    expect(tableIds(billingKept.document)).not.toContain(tableId);
  }

  // Override: both copied tables clash and replace Billing's, so the count stays at 3.
  await openMakeCopyFromCard(page, cardOf(page, ordersId));
  await addIntoDiagram(page, billingId, "Override existing");

  // The first toast may still show, so the stored revision says when the second save landed.
  await expect
    .poll(async () => (await storedCopy(page, billingId)).revision)
    .toBe(billingKept.revision + 1);
  await expect(cardOf(page, billingId)).toContainText("3 tables");
  const billingOverridden = await storedCopy(page, billingId);
  expect(billingOverridden.revision).toBe(billingKept.revision + 1);
  expect(tableNames(billingOverridden.document)).toEqual(["table_1", "table_1_copy", "table_2"]);
  const keptTableId = (document: CopiedDocument, tableName: string) =>
    document.schema.tables.find((table) => table.name === tableName)?.id;
  expect(keptTableId(billingOverridden.document, "table_1_copy")).toBe(
    keptTableId(billingKept.document, "table_1_copy"),
  );
  for (const tableName of ["table_1", "table_2"]) {
    expect(keptTableId(billingOverridden.document, tableName)).not.toBe(
      keptTableId(billingKept.document, tableName),
    );
  }

  // Orders, the source, is as it was.
  expect(await storedCopy(page, ordersId)).toEqual(ordersBefore);
});

test("DM-11.6 File > Make a copy into another diagram from the editor on the server build", async ({
  page,
  server,
}) => {
  await setUpThroughApi(page.request);
  const ordersId = await storeDiagram(page.request, { name: "Orders", tableCount: 2 });
  const billingId = await storeDiagram(page.request, { name: "Billing", tableCount: 1 });
  const billingBefore = await storedCopy(page, billingId);

  await page.goto("/");
  await cardOf(page, ordersId).getByRole("link").click();
  await expect(page.getByTestId("editor-title")).toHaveText("Orders");

  await openMakeCopyInEditor(page);
  await addIntoDiagram(page, billingId, "Keep both");

  await expect(page.getByText("Added to Billing", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(`${server.origin}/d/${ordersId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Orders");
  const billingAfter = await storedCopy(page, billingId);
  expect(billingAfter.revision).toBe(billingBefore.revision + 1);
  expect(tableNames(billingAfter.document)).toEqual(["table_1", "table_1_copy", "table_2"]);
});
