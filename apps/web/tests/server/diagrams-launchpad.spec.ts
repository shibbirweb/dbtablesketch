// New diagram on the server build's start page, the launchpad (DM-07.1 to DM-07.6, DB-02.1, DB-10.1,
// DB-15.1): the name, the
// dialect and how to start; Create with Empty creates the diagram on the server before the editor
// opens, Import SQL then opens the Import dialog, Open a file creates a file's document as it is,
// a file dropped on the page opens the launchpad with it, and a failed create keeps the dialog
// open with the reason and the values. Each test starts its own fresh server (server-fixture.ts)
// and signs in through the API.
import { readFileSync } from "node:fs";

import type { Locator, Page, Route } from "@playwright/test";

import { tableCount } from "../e2e/canvas-behavior-pages";
import {
  backButton,
  expectStep,
  importDialog,
  importReading,
  pasteAndGoNext,
  showReview,
} from "../e2e/import-dialog-pages";
import { setUpThroughApi } from "./account-steps";
import { storedDiagram, storedDocument } from "./diagram-steps";
import { expect, test } from "./server-fixture";

const blogFileText = readFileSync(
  new URL("../../../../packages/file-format/fixtures/valid/blog.dbts.json", import.meta.url),
  "utf8",
);
const blogId = (JSON.parse(blogFileText) as { id: string }).id;
const blogFile = {
  name: "blog.dbts.json",
  mimeType: "application/json",
  buffer: Buffer.from(blogFileText),
};

/** Two new tables and a view the import skips. */
const giftCardsSql = `CREATE TABLE gift_cards (
  id serial PRIMARY KEY,
  code varchar(40) NOT NULL UNIQUE
);
CREATE TABLE gift_card_uses (
  id serial PRIMARY KEY,
  gift_card_id integer NOT NULL REFERENCES gift_cards (id)
);
CREATE VIEW unused_gift_cards AS SELECT * FROM gift_cards;
`;

/** Sets the server up, signs the page in and opens the start page. */
async function openTheStartPage(page: Page): Promise<void> {
  await setUpThroughApi(page.request);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
}

/** New diagram on the start page: the launchpad. */
async function openTheLaunchpad(page: Page) {
  // The page's own New diagram comes first; a user with no diagrams also has the first-use
  // state's (DM-01.4).
  await page.getByRole("button", { name: "New diagram" }).first().click();
  const launchpad = page.getByRole("dialog", { name: "New diagram" });
  await expect(launchpad).toBeVisible();
  return launchpad;
}

function isCreateRequest(route: Route): boolean {
  return route.request().method() === "POST";
}

/** Chooses Open a file and the blog file in the launchpad. */
async function chooseBlogFile(launchpad: Locator): Promise<void> {
  await launchpad.getByRole("radio", { name: "Open a file (.dbts.json)" }).check();
  await expect(launchpad.locator("[data-launchpad-file-name]")).toHaveText("No file chosen");
  await launchpad.locator("[data-launchpad-file-input]").setInputFiles(blogFile);
  await expect(launchpad.locator("[data-launchpad-file-name]")).toHaveText("blog.dbts.json");
}

/** Waits for the next `POST /api/diagrams` answer and returns the created id. */
async function createdDiagramId(page: Page, create: () => Promise<void>): Promise<string> {
  const createAnswer = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/api/diagrams" &&
      response.status() === 201,
  );
  await create();
  return ((await (await createAnswer).json()) as { id: string }).id;
}

/**
 * Drops a file on the page the way the browser does, with a DataTransfer holding it (the steps of
 * PG-09.1's drop in `../e2e/diagram-files.ts`).
 */
async function dropFile(page: Page, file: { name: string; text: string }): Promise<void> {
  const dataTransfer = await page.evaluateHandle(({ name, text }) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], name, { type: "application/octet-stream" }));
    return transfer;
  }, file);
  // Until the page has started, nothing listens for the drag yet: enter again until it shows.
  await expect(async () => {
    await page.dispatchEvent("body", "dragenter", { dataTransfer });
    await expect(page.getByTestId("file-drop-target")).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.dispatchEvent("body", "dragover", { dataTransfer });
  await page.dispatchEvent("body", "drop", { dataTransfer });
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

test("DB-02.1 the launchpad creates a MariaDB diagram on the server", async ({ page, server }) => {
  await openTheStartPage(page);
  const launchpad = await openTheLaunchpad(page);
  await launchpad.getByRole("textbox", { name: "Name" }).fill("Library");
  await launchpad.getByRole("radio", { name: "MariaDB" }).check();

  const diagramId = await createdDiagramId(page, () =>
    launchpad.getByRole("button", { name: "Create" }).click(),
  );

  await expect(page).toHaveURL(`${server.origin}/d/${diagramId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Library");
  await expect(page.getByTestId("status-bar")).toContainText("MariaDB");
  expect((await storedDocument(page, diagramId)).document.dialect).toBe("mariadb");
});

test("DB-10.1 the launchpad creates a SQLite diagram on the server", async ({ page, server }) => {
  await openTheStartPage(page);
  const launchpad = await openTheLaunchpad(page);
  await launchpad.getByRole("textbox", { name: "Name" }).fill("Library");
  await launchpad.getByRole("radio", { name: "SQLite" }).check();

  const diagramId = await createdDiagramId(page, () =>
    launchpad.getByRole("button", { name: "Create" }).click(),
  );

  await expect(page).toHaveURL(`${server.origin}/d/${diagramId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Library");
  await expect(page.getByTestId("status-bar")).toContainText("SQLite");
  expect((await storedDocument(page, diagramId)).document.dialect).toBe("sqlite");
});

test("DB-15.1 the launchpad creates a SQL Server diagram on the server", async ({
  page,
  server,
}) => {
  await openTheStartPage(page);
  const launchpad = await openTheLaunchpad(page);
  await launchpad.getByRole("textbox", { name: "Name" }).fill("Library");
  await launchpad.getByRole("radio", { name: "SQL Server" }).check();

  const diagramId = await createdDiagramId(page, () =>
    launchpad.getByRole("button", { name: "Create" }).click(),
  );

  await expect(page).toHaveURL(`${server.origin}/d/${diagramId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Library");
  await expect(page.getByTestId("status-bar")).toContainText("SQL Server");
  expect((await storedDocument(page, diagramId)).document.dialect).toBe("sqlserver");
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

test("DM-07.3 Create with Import SQL opens the editor with the Import dialog; applying fills the diagram", async ({
  page,
  server,
}) => {
  await openTheStartPage(page);
  const launchpad = await openTheLaunchpad(page);
  await launchpad.getByRole("textbox", { name: "Name" }).fill("Gift cards");
  await launchpad.getByRole("radio", { name: "PostgreSQL" }).check();
  await launchpad.getByRole("radio", { name: "Import SQL" }).check();

  const diagramId = await createdDiagramId(page, () =>
    launchpad.getByRole("button", { name: "Create" }).click(),
  );

  await expect(page).toHaveURL(`${server.origin}/d/${diagramId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Gift cards");
  const dialog = importDialog(page);
  await expect(dialog).toBeVisible();
  // The empty diagram is on the server before anything is imported.
  expect(await storedDiagram(page, diagramId)).toEqual({ revision: 1, name: "Gift cards" });

  await expectStep(dialog, "Source");
  await pasteAndGoNext(dialog, giftCardsSql);
  await importReading(dialog);
  await expect(page.getByText("Imported 2 tables")).toBeVisible();
  await expect(tableCount(page)).toContainText(/(^|\D)2 tables/);

  const saveAnswer = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      new URL(response.url()).pathname === `/api/diagrams/${diagramId}`,
  );
  await page.keyboard.press("ControlOrMeta+s");
  expect((await saveAnswer).status()).toBe(200);
  const { revision, document } = await storedDocument(page, diagramId);
  expect(revision).toBe(2);
  expect(document.schema.tables.map((table) => table.name).sort()).toEqual([
    "gift_card_uses",
    "gift_cards",
  ]);
});

test("DM-07.3 Cancel in the Import dialog leaves the empty diagram on the server", async ({
  page,
  server,
}) => {
  await openTheStartPage(page);
  const launchpad = await openTheLaunchpad(page);
  await launchpad.getByRole("textbox", { name: "Name" }).fill("Gift cards");
  await launchpad.getByRole("radio", { name: "Import SQL" }).check();
  const diagramId = await createdDiagramId(page, () =>
    launchpad.getByRole("button", { name: "Create" }).click(),
  );
  await expect(page).toHaveURL(`${server.origin}/d/${diagramId}`);
  const dialog = importDialog(page);
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("region", { name: "Start your diagram" })).toBeVisible();
  const { revision, document } = await storedDocument(page, diagramId);
  expect(revision).toBe(1);
  expect(document).toMatchObject({ name: "Gift cards" });
  expect(document.schema.tables).toEqual([]);

  // The Import dialog opens once, right after Create: a reload opens the diagram alone.
  await page.reload();
  await expect(page.getByTestId("editor-title")).toHaveText("Gift cards");
  await expect(page.getByRole("region", { name: "Start your diagram" })).toBeVisible();
  await expect(importDialog(page)).toBeHidden();
});

test("DM-07.4 Open a file fills the name and dialect and creates the document on the server", async ({
  page,
  server,
}) => {
  await openTheStartPage(page);
  const launchpad = await openTheLaunchpad(page);
  const create = launchpad.getByRole("button", { name: "Create" });
  await launchpad.getByRole("radio", { name: "Open a file (.dbts.json)" }).check();
  // Nothing to create until a file is chosen.
  await expect(create).toBeDisabled();

  await chooseBlogFile(launchpad);
  const nameField = launchpad.getByRole("textbox", { name: "Name" });
  await expect(nameField).toHaveValue("Blog");
  await expect(nameField).not.toBeEditable();
  const dialectField = launchpad.getByRole("textbox", { name: "Database" });
  await expect(dialectField).toHaveValue("PostgreSQL");
  await expect(dialectField).not.toBeEditable();

  const diagramId = await createdDiagramId(page, () => create.click());

  expect(diagramId).toBe(blogId);
  await expect(page).toHaveURL(`${server.origin}/d/${blogId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  await expect(tableCount(page)).toContainText(/(^|\D)2 tables/);
  // The document went to the server as it is.
  const { revision, document } = await storedDocument(page, blogId);
  expect(revision).toBe(1);
  expect(document).toEqual(JSON.parse(blogFileText));
});

test("DM-07.4 opening the same file twice gives two diagrams", async ({ page, server }) => {
  await openTheStartPage(page);
  let launchpad = await openTheLaunchpad(page);
  await chooseBlogFile(launchpad);
  const firstId = await createdDiagramId(page, () =>
    launchpad.getByRole("button", { name: "Create" }).click(),
  );
  await expect(page).toHaveURL(`${server.origin}/d/${firstId}`);

  await page.goBack();
  await expect(page).toHaveURL(`${server.origin}/`);
  launchpad = await openTheLaunchpad(page);
  await chooseBlogFile(launchpad);
  const conflictAnswer = page.waitForResponse(
    (response) => response.request().method() === "POST" && response.status() === 409,
  );
  const secondId = await createdDiagramId(page, () =>
    launchpad.getByRole("button", { name: "Create" }).click(),
  );
  expect((await conflictAnswer).status()).toBe(409);

  expect(firstId).toBe(blogId);
  expect(secondId).not.toBe(blogId);
  await expect(page).toHaveURL(`${server.origin}/d/${secondId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
  const second = await storedDocument(page, secondId);
  expect(second.revision).toBe(1);
  expect(second.document.schema.tables.map((table) => table.name)).toEqual(["users", "posts"]);

  const list = await page.request.get("/api/diagrams");
  const listed = (await list.json()) as { id: string; name: string }[];
  expect(listed.map((diagram) => diagram.id).sort()).toEqual([blogId, secondId].sort());
  expect(listed.map((diagram) => diagram.name)).toEqual(["Blog", "Blog"]);
});

test("DM-07.4 a file the server refuses shows the reason and creates nothing", async ({
  page,
  server,
}) => {
  await openTheStartPage(page);
  const launchpad = await openTheLaunchpad(page);
  await chooseBlogFile(launchpad);
  await page.route("**/api/diagrams", async (route) => {
    if (!isCreateRequest(route)) {
      await route.continue();
      return;
    }
    await route.fulfill({
      status: 422,
      contentType: "application/json",
      body: JSON.stringify({
        error: {
          code: "invalid_document",
          message: "The document is not a valid diagram: /schema/tables/0/name is missing.",
        },
      }),
    });
  });

  await launchpad.getByRole("button", { name: "Create" }).click();

  const problem = launchpad.getByRole("alert");
  await expect(problem).toContainText("The diagram was not created.");
  await expect(problem).toContainText(
    "The document is not a valid diagram: /schema/tables/0/name is missing.",
  );
  await expect(launchpad).toBeVisible();
  await expect(page).toHaveURL(`${server.origin}/`);
  const list = await page.request.get("/api/diagrams");
  expect(await list.json()).toEqual([]);
});

test("DM-07.5 dropping a .dbts.json file opens the launchpad with Open a file and that file", async ({
  page,
  server,
}) => {
  await openTheStartPage(page);

  await dropFile(page, { name: "blog.dbts.json", text: blogFileText });

  const launchpad = page.getByRole("dialog", { name: "New diagram" });
  await expect(launchpad).toBeVisible();
  await expect(launchpad.getByRole("radio", { name: "Open a file (.dbts.json)" })).toBeChecked();
  await expect(launchpad.locator("[data-launchpad-file-name]")).toHaveText("blog.dbts.json");
  await expect(launchpad.getByRole("textbox", { name: "Name" })).toHaveValue("Blog");
  await expect(launchpad.getByRole("textbox", { name: "Database" })).toHaveValue("PostgreSQL");
  // Nothing is created until Create.
  await expect(page).toHaveURL(`${server.origin}/`);

  const diagramId = await createdDiagramId(page, () =>
    launchpad.getByRole("button", { name: "Create" }).click(),
  );
  expect(diagramId).toBe(blogId);
  await expect(page).toHaveURL(`${server.origin}/d/${blogId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
});

test("DM-07.5 dropping a .sql file opens it with Import SQL, and the file waits in the Import dialog", async ({
  page,
  server,
}) => {
  await openTheStartPage(page);

  await dropFile(page, { name: "gift-cards.sql", text: giftCardsSql });

  const launchpad = page.getByRole("dialog", { name: "New diagram" });
  await expect(launchpad).toBeVisible();
  await expect(launchpad.getByRole("radio", { name: "Import SQL" })).toBeChecked();
  await expect(launchpad.locator("[data-launchpad-imported-file]")).toContainText("gift-cards.sql");
  await launchpad.getByRole("textbox", { name: "Name" }).fill("Gift cards");
  await launchpad.getByRole("radio", { name: "PostgreSQL" }).check();

  const diagramId = await createdDiagramId(page, () =>
    launchpad.getByRole("button", { name: "Create" }).click(),
  );

  await expect(page).toHaveURL(`${server.origin}/d/${diagramId}`);
  const dialog = importDialog(page);
  await expect(dialog).toBeVisible();
  // The file is read already, so the dialog opens on Options; Source has it as an upload.
  await expectStep(dialog, "Options");
  await expect(dialog.locator("[data-import-file-name]")).toHaveText("gift-cards.sql");
  await backButton(dialog).click();
  await expect(dialog.getByRole("radio", { name: /^Upload a file/ })).toBeChecked();
  await expect(dialog.locator("[data-import-file-name]")).toHaveText("gift-cards.sql");
  await dialog.getByRole("button", { name: "Next", exact: true }).click();
  await showReview(dialog);
  await expect(dialog.locator("[data-import-counts]")).toHaveText(
    "2 tables, 4 columns, 1 relationship, 0 indexes",
  );
  await importReading(dialog);
  await expect(tableCount(page)).toContainText(/(^|\D)2 tables/);
});

for (const file of [
  { name: "gift-cards.dbml", text: "Table gift_cards {\n  id bigint [pk]\n}\n", format: "dbml" },
  {
    name: "schema.rb",
    text: 'ActiveRecord::Schema[8.1].define(version: 1) do\n  create_table "gift_cards"\nend\n',
    format: "rails",
  },
]) {
  test(`DM-07.5 IM-09.7 dropping ${file.name} opens it with Import, and the file waits in the Import dialog`, async ({
    page,
    server,
  }) => {
    await openTheStartPage(page);

    await dropFile(page, file);

    const launchpad = page.getByRole("dialog", { name: "New diagram" });
    await expect(launchpad.getByRole("radio", { name: "Import SQL, DBML" })).toBeChecked();
    await expect(launchpad.locator("[data-launchpad-imported-file]")).toContainText(file.name);

    const diagramId = await createdDiagramId(page, () =>
      launchpad.getByRole("button", { name: "Create" }).click(),
    );

    await expect(page).toHaveURL(`${server.origin}/d/${diagramId}`);
    const dialog = importDialog(page);
    await expect(dialog.locator("[data-import-file-name]")).toHaveText(file.name);
    await expect(dialog.getByRole("combobox", { name: /^Format/ })).toHaveValue(file.format);
    await showReview(dialog);
    await expect(dialog.locator("[data-import-counts]")).toContainText("1 table, 1 column,");
  });
}
