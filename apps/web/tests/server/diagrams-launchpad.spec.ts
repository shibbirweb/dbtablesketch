// New diagram on the server build's start page, the launchpad (DM-07.1, DM-07.2, DM-07.6): the
// name, the dialect and how to start; Create with Empty creates the diagram on the server before
// the editor opens, and a failed create keeps the dialog open with the reason and the values. Each
// test starts its own fresh server (server-fixture.ts) and signs in through the API.
import type { Page, Route } from "@playwright/test";

import { setUpThroughApi } from "./account-steps";
import { storedDiagram } from "./diagram-steps";
import { expect, test } from "./server-fixture";

/** Sets the server up, signs the page in and opens the start page. */
async function openTheStartPage(page: Page): Promise<void> {
  await setUpThroughApi(page.request);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
}

/** New diagram on the start page: the launchpad. */
async function openTheLaunchpad(page: Page) {
  await page.getByRole("button", { name: "New diagram" }).click();
  const launchpad = page.getByRole("dialog", { name: "New diagram" });
  await expect(launchpad).toBeVisible();
  return launchpad;
}

function isCreateRequest(route: Route): boolean {
  return route.request().method() === "POST";
}

test("DM-07.1 New diagram opens the launchpad with the name, MySQL chosen and Empty chosen; Create is disabled while the name is only spaces", async ({
  page,
}) => {
  await openTheStartPage(page);
  const launchpad = await openTheLaunchpad(page);

  const nameField = launchpad.getByRole("textbox", { name: "Name" });
  await expect(nameField).toHaveValue("Untitled diagram");
  await expect(launchpad.getByRole("radio", { name: "MySQL" })).toBeChecked();
  await expect(launchpad.getByRole("radio", { name: "PostgreSQL" })).not.toBeChecked();
  const startChoices = launchpad.getByRole("group", { name: "Start with" });
  await expect(startChoices.getByRole("radio", { name: "Empty" })).toBeChecked();
  await expect(startChoices.getByRole("radio", { name: "Import SQL" })).not.toBeChecked();
  await expect(
    startChoices.getByRole("radio", { name: "Open a file (.dbts.json)" }),
  ).not.toBeChecked();
  // Static mode's save places are not asked on the server (D2 of the server-saving plan).
  await expect(launchpad).not.toContainText("browser");

  const create = launchpad.getByRole("button", { name: "Create" });
  await expect(create).toBeEnabled();
  await nameField.fill("   ");
  await expect(create).toBeDisabled();
  await nameField.fill(" Orders ");
  await expect(create).toBeEnabled();
});

test("DM-07.2 Create with Empty creates the diagram on the server before the editor opens, and the editor shows Start your diagram", async ({
  page,
  server,
}) => {
  await openTheStartPage(page);
  const launchpad = await openTheLaunchpad(page);
  await launchpad.getByRole("textbox", { name: "Name" }).fill("  Orders  ");
  await launchpad.getByRole("radio", { name: "PostgreSQL" }).check();

  const createAnswer = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/api/diagrams",
  );
  await launchpad.getByRole("button", { name: "Create" }).click();
  const answer = await createAnswer;
  expect(answer.status()).toBe(201);
  const created = (await answer.json()) as { id: string; revision: number };
  expect(created.revision).toBe(1);

  await expect(page).toHaveURL(`${server.origin}/d/${created.id}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Orders");
  await expect(page.getByRole("region", { name: "Start your diagram" })).toBeVisible();
  // The editor opened the diagram the server holds, so nothing was left to save.
  expect(await storedDiagram(page, created.id)).toEqual({ revision: 1, name: "Orders" });

  await page.reload();
  await expect(page).toHaveURL(`${server.origin}/d/${created.id}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Orders");

  await page.goBack();
  await expect(page).toHaveURL(`${server.origin}/`);
  await expect(
    page.getByRole("list", { name: "Your diagrams" }).getByRole("link", { name: "Orders" }),
  ).toBeVisible();
});

test("DM-07.6 a failed create keeps the dialog open with the reason and the values", async ({
  page,
  server,
}) => {
  await openTheStartPage(page);
  const launchpad = await openTheLaunchpad(page);
  const nameField = launchpad.getByRole("textbox", { name: "Name" });
  await nameField.fill("Orders");
  await launchpad.getByRole("radio", { name: "PostgreSQL" }).check();
  const create = launchpad.getByRole("button", { name: "Create" });
  const problem = launchpad.getByRole("alert");

  // A 5xx: the server's own message is the reason.
  await page.route("**/api/diagrams", async (route) => {
    if (!isCreateRequest(route)) {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "internal_error", message: "The server could not store the diagram." },
      }),
    });
  });
  await create.click();
  await expect(problem).toContainText("The diagram was not created.");
  await expect(problem).toContainText("The server could not store the diagram.");
  await expect(launchpad).toBeVisible();
  await expect(nameField).toHaveValue("Orders");
  await expect(launchpad.getByRole("radio", { name: "PostgreSQL" })).toBeChecked();
  await expect(page).toHaveURL(`${server.origin}/`);

  // A network error: the server could not be reached.
  await page.unrouteAll({ behavior: "wait" });
  await page.route("**/api/diagrams", async (route) => {
    if (!isCreateRequest(route)) {
      await route.continue();
      return;
    }
    await route.abort();
  });
  await create.click();
  await expect(problem).toContainText(
    "Could not reach the server. Check your connection and try again.",
  );
  await expect(launchpad).toBeVisible();
  await expect(nameField).toHaveValue("Orders");
  await expect(launchpad.getByRole("radio", { name: "PostgreSQL" })).toBeChecked();
  await expect(page).toHaveURL(`${server.origin}/`);

  // Nothing was created on the server.
  const list = await page.request.get("/api/diagrams");
  expect(list.status()).toBe(200);
  expect(await list.json()).toEqual([]);
});
