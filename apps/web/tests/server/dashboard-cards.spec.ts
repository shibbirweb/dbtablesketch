// The server dashboard's cards and first-use state (DM-01.1, DM-01.3, DM-01.4, DM-01.7, DM-11.1):
// one card per diagram of the signed-in user from one list request, each with its thumbnail or
// placeholder and its fields, a link into the editor, and "No diagrams yet" for a user with none.
// Each test starts its own fresh server (server-fixture.ts) and sets up its diagrams through the
// API.
import { answeredStorageState } from "../e2e/first-visit-answered";
import { openSignUpThroughApi, setUpThroughApi, signUpMemberInPage } from "./account-steps";
import {
  cardGrid,
  cardOf,
  countListRequests,
  diagramDocument,
  expectCardNames,
  goBackThroughTheLogo,
  storeDiagram,
  tinyWebpImage,
} from "./dashboard-pages";
import { expect, test } from "./server-fixture";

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
