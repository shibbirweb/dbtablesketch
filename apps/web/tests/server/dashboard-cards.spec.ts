// The server dashboard's cards and first-use state (DM-01.1, DM-01.3, DM-01.4, DM-01.7, DM-11.1):
// one card per diagram of the signed-in user from one list request, each with its thumbnail or
// placeholder and its fields, a link into the editor, and "No diagrams yet" for a user with none.
// Each test starts its own fresh server (server-fixture.ts) and sets up its diagrams through the
// API.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import type { APIRequestContext, Page } from "@playwright/test";

import { answeredStorageState } from "../e2e/first-visit-answered";
import { openSignUpThroughApi, setUpThroughApi, signUpMemberInPage } from "./account-steps";
import { expect, test } from "./server-fixture";

const emptyDocument = JSON.parse(
  readFileSync(
    new URL("../../../../packages/file-format/fixtures/valid/empty.dbts.json", import.meta.url),
    "utf8",
  ),
) as Record<string, unknown>;

/** A 1 by 1 pixel lossless WebP image, small enough to build in the test. */
const tinyWebpImage = Buffer.from("UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==", "base64");

type DiagramFields = {
  name: string;
  description?: string;
  dialect?: string;
  tableCount?: number;
};

/** A table with one id column, placed in a row by its position. */
function tableAt(position: number) {
  return {
    id: randomUUID(),
    schema_id: null,
    name: `table_${position + 1}`,
    alias: null,
    comment: "",
    color: null,
    group_id: null,
    columns: [
      {
        id: randomUUID(),
        name: "id",
        type: { name: "bigint", params: [], array_dims: 0 },
        nullable: false,
        primary_key: true,
        unique: false,
        auto_increment: true,
        identity: null,
        unsigned: false,
        default: null,
        checks: [],
        comment: "",
      },
    ],
    indexes: [],
    checks: [],
    records: null,
  };
}

/** A diagram document with a new id, the given fields and that many tables. */
function diagramDocument(fields: DiagramFields): { id: string; text: string } {
  const tables = Array.from({ length: fields.tableCount ?? 0 }, (_, position) => tableAt(position));
  const tableLayouts = Object.fromEntries(
    tables.map((table, position) => [
      table.id,
      { x: position * 300, y: 0, width: 240, collapsed: false, locked: false },
    ]),
  );
  const id = randomUUID();
  const document = {
    ...emptyDocument,
    id,
    name: fields.name,
    description: fields.description ?? "",
    dialect: fields.dialect ?? "mysql",
    schema: { ...(emptyDocument.schema as object), tables },
    layout: { ...(emptyDocument.layout as object), tables: tableLayouts },
  };
  return { id, text: JSON.stringify(document) };
}

/** Stores a diagram for the user signed in on `request` and returns its id. */
async function storeDiagram(request: APIRequestContext, fields: DiagramFields): Promise<string> {
  const { id, text } = diagramDocument(fields);
  const created = await request.post("/api/diagrams", {
    data: text,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  return id;
}

/** Counts the page's `GET /api/diagrams` list requests from now on. */
function countListRequests(page: Page): () => number {
  let listRequests = 0;
  page.on("request", (request) => {
    if (request.method() === "GET" && new URL(request.url()).pathname === "/api/diagrams") {
      listRequests += 1;
    }
  });
  return () => listRequests;
}

const cardGrid = (page: Page) => page.getByRole("list", { name: "Your diagrams" });

const cardOf = (page: Page, diagramId: string) =>
  page.locator(`[data-dashboard-diagram="${diagramId}"]`);

async function expectCardNames(page: Page, diagramNames: string[]): Promise<void> {
  await expect(cardGrid(page).locator("[data-diagram-name]")).toHaveText(diagramNames, {
    useInnerText: true,
  });
}

/** Back to the dashboard the way a user goes, through the top bar logo (PG-08.9). */
async function goBackThroughTheLogo(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
}

test("DM-01.1 each user sees only their own diagrams from one list request", async ({
  page,
  browser,
  server,
}) => {
  await setUpThroughApi(page.request);
  await storeDiagram(page.request, { name: "Orders" });
  await storeDiagram(page.request, { name: "Billing" });
  await openSignUpThroughApi(page.request, true);

  const memberContext = await browser.newContext({
    baseURL: server.origin,
    storageState: answeredStorageState(server.origin),
  });
  const memberPage = await memberContext.newPage();
  await signUpMemberInPage(memberPage);
  await storeDiagram(memberPage.request, { name: "Recipes" });

  const adminListRequests = countListRequests(page);
  await page.goto("/");
  // Last edited, newest first: Billing was saved after Orders.
  await expectCardNames(page, ["Billing", "Orders"]);
  await page.waitForLoadState("networkidle");
  expect(adminListRequests()).toBe(1);

  const memberListRequests = countListRequests(memberPage);
  await memberPage.goto("/");
  await expectCardNames(memberPage, ["Recipes"]);
  await memberPage.waitForLoadState("networkidle");
  expect(memberListRequests()).toBe(1);

  await memberContext.close();
});

test("DM-11.1 a card shows its fields", async ({ page }) => {
  await setUpThroughApi(page.request);
  const diagramId = await storeDiagram(page.request, {
    name: "Orders",
    description: "Orders, their lines and the customers who placed them",
    dialect: "postgresql",
    tableCount: 7,
  });

  await page.goto("/");
  const card = cardOf(page, diagramId);
  await expect(card.locator("[data-diagram-name]")).toHaveText("Orders");
  await expect(card.locator("[data-diagram-description]")).toHaveText(
    "Orders, their lines and the customers who placed them",
  );
  await expect(card.locator("[data-diagram-dialect]")).toHaveText("PostgreSQL");
  await expect(card.locator("[data-diagram-table-count]")).toHaveText("7 tables");
  await expect(card.locator("[data-diagram-edited]")).toHaveText("Edited just now");
  await expect(card.locator("[data-diagram-created]")).toHaveText("Created just now");
  // The exact local time is the tooltip (DM-11.2).
  await expect(card.locator("[data-diagram-edited]")).toHaveAttribute("title", /\d{4}/);
  await expect(card.locator("[data-diagram-created]")).toHaveAttribute("title", /\d{4}/);
});

test("DM-01.3 a card opens the editor, and Ctrl or Cmd click a new tab", async ({
  page,
  context,
  server,
}) => {
  await setUpThroughApi(page.request);
  const diagramId = await storeDiagram(page.request, { name: "Orders" });
  await page.goto("/");
  const cardLink = cardOf(page, diagramId).getByRole("link");

  await cardLink.click();
  await expect(page).toHaveURL(`${server.origin}/d/${diagramId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Orders");
  await goBackThroughTheLogo(page);

  const ctrlClickedPage = context.waitForEvent("page");
  await cardLink.click({ modifiers: ["ControlOrMeta"] });
  const newTab = await ctrlClickedPage;
  await expect(newTab).toHaveURL(`${server.origin}/d/${diagramId}`);
  await newTab.close();
  await expect(page).toHaveURL(`${server.origin}/`);

  const middleClickedPage = context.waitForEvent("page");
  await cardLink.click({ button: "middle" });
  const secondNewTab = await middleClickedPage;
  await expect(secondNewTab).toHaveURL(`${server.origin}/d/${diagramId}`);
  await secondNewTab.close();
  await expect(page).toHaveURL(`${server.origin}/`);

  await cardLink.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`${server.origin}/d/${diagramId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Orders");
});

test("DM-01.4 no diagrams shows the first-use state, replaced by the list once one exists", async ({
  page,
  server,
}) => {
  await setUpThroughApi(page.request);
  await page.goto("/");
  const firstUse = page.locator("[data-dashboard-first-use]");
  await expect(firstUse.getByText("No diagrams yet")).toBeVisible();
  await expect(cardGrid(page)).toHaveCount(0);

  await firstUse.getByRole("button", { name: "Import" }).click();
  const launchpad = page.getByRole("dialog", { name: "New diagram" });
  const startChoices = launchpad.getByRole("group", { name: "Start with" });
  await expect(startChoices.getByRole("radio", { name: "Import SQL" })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(launchpad).toBeHidden();

  await firstUse.getByRole("button", { name: "New diagram" }).click();
  await expect(startChoices.getByRole("radio", { name: "Empty" })).toBeChecked();
  await launchpad.getByRole("textbox", { name: "Name" }).fill("Orders");
  await launchpad.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(new RegExp(`^${server.origin}/d/`));
  await expect(page.getByTestId("editor-title")).toHaveText("Orders");

  await goBackThroughTheLogo(page);
  await expectCardNames(page, ["Orders"]);
  await expect(page.locator("[data-dashboard-first-use]")).toHaveCount(0);
});

test("DM-01.7 a card shows the thumbnail by revision, else a placeholder", async ({ page }) => {
  await setUpThroughApi(page.request);
  const pictured = diagramDocument({ name: "Pictured", tableCount: 2 });
  const created = await page.request.post("/api/diagrams", {
    data: pictured.text,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  const emptyId = await storeDiagram(page.request, { name: "Empty one" });
  const sevenTablesId = await storeDiagram(page.request, { name: "Seven", tableCount: 7 });

  const uploaded = await page.request.put(`/api/diagrams/${pictured.id}/thumbnail?revision=1`, {
    data: tinyWebpImage,
    headers: { "Content-Type": "image/webp" },
  });
  expect(uploaded.status()).toBe(204);

  await page.goto("/");
  const thumbnail = cardOf(page, pictured.id).locator("[data-diagram-thumbnail] img");
  await expect(thumbnail).toHaveAttribute(
    "src",
    `/api/diagrams/${pictured.id}/thumbnail?revision=1`,
  );
  await expect
    .poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await expect(cardOf(page, pictured.id).locator("[data-thumbnail-placeholder]")).toHaveCount(0);

  const emptyPlaceholder = cardOf(page, emptyId).locator("[data-thumbnail-placeholder]");
  await expect(emptyPlaceholder).toContainText("MySQL");
  await expect(emptyPlaceholder).toContainText("Empty diagram");
  await expect(cardOf(page, emptyId).locator("img")).toHaveCount(0);
  await expect(cardOf(page, sevenTablesId).locator("[data-thumbnail-placeholder]")).toContainText(
    "7 tables",
  );

  // A later save and its new thumbnail give a new address, so the card never shows the old one.
  const saved = await page.request.put(`/api/diagrams/${pictured.id}?base_revision=1`, {
    data: pictured.text,
    headers: { "Content-Type": "application/json" },
  });
  expect(saved.status()).toBe(200);
  const uploadedAgain = await page.request.put(
    `/api/diagrams/${pictured.id}/thumbnail?revision=2`,
    { data: tinyWebpImage, headers: { "Content-Type": "image/webp" } },
  );
  expect(uploadedAgain.status()).toBe(204);
  await page.reload();
  await expect(thumbnail).toHaveAttribute(
    "src",
    `/api/diagrams/${pictured.id}/thumbnail?revision=2`,
  );
});
