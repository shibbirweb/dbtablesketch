// The smoke spec against the Docker image (SV-02.6): docker.yml starts the built image with only
// `-p 8080:8080 -v <volume>:/data` and this spec walks a new user's first minutes through the
// pages: set up the admin, sign in, create a diagram, add a table, import SQL, save, reload and
// find both tables. It never starts or stops the container (playwright.docker.config.ts), and it
// sets the instance up for good, so it is the only test and runs once.
import { expect, type Page, test } from "@playwright/test";

import { tableCount } from "../e2e/canvas-behavior-pages";
import { tableNode } from "../e2e/canvas-diagrams";
import { admin, signedInUser } from "../server/account-steps";

const diagramName = "Docker smoke";
const ordersSql = "CREATE TABLE orders (id INT PRIMARY KEY, customer_id INT);";

/** The setup page with the keyboard alone, as SV-03.2's test fills it. */
async function setUpTheAdmin(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page).toHaveURL(/\/setup$/);
  await expect(page.getByRole("heading", { name: "Set up this server" })).toBeVisible();
  await expect(page.getByLabel("Name")).toBeFocused();
  await page.keyboard.type(admin.name);
  await page.keyboard.press("Tab");
  await page.keyboard.type(admin.email);
  await page.keyboard.press("Tab");
  await page.keyboard.type(admin.password);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
}

/** The sign-in page with the keyboard alone, as SV-04.1's tests fill it. */
async function signInTheAdmin(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login(\?|$)/);
  await expect(page.getByLabel("Email")).toBeFocused();
  await page.keyboard.type(admin.email);
  await page.keyboard.press("Tab");
  await page.keyboard.type(admin.password);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Your diagrams" })).toBeVisible();
}

/** New diagram, the name, Empty and Create (DM-07.2); returns the id the server gave it. */
async function createEmptyDiagram(page: Page): Promise<string> {
  // The page's own New diagram comes first; a user with no diagrams also has the first-use
  // state's (DM-01.4).
  await page.getByRole("button", { name: "New diagram" }).first().click();
  const launchpad = page.getByRole("dialog", { name: "New diagram" });
  await expect(launchpad).toBeVisible();
  await launchpad.getByRole("textbox", { name: "Name" }).fill(diagramName);
  await expect(
    launchpad.getByRole("group", { name: "Start with" }).getByRole("radio", { name: "Empty" }),
  ).toBeChecked();
  const createAnswer = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/api/diagrams",
  );
  await launchpad.getByRole("button", { name: "Create" }).click();
  const answer = await createAnswer;
  expect(answer.status()).toBe(201);
  const diagramId = ((await answer.json()) as { id: string }).id;
  await expect(page).toHaveURL(new RegExp(`/d/${diagramId}$`));
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
  return diagramId;
}

/** The toolbar's Table, then the new table's name in the inspector (TB-01.1, TB-03.1). */
async function addCustomersTable(page: Page): Promise<void> {
  await page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true })
    .click();
  const nameField = page.getByRole("textbox", { name: "Name", exact: true });
  await expect(nameField).toBeFocused();
  await nameField.fill("customers");
  await nameField.press("Enter");
  await expect(tableNode(page, "customers")).toBeVisible();
}

/** File > Import, the pasted SQL, Read and Import (the steps of PG-10.2's import test). */
async function importOrdersSql(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: /^Import/ }).click();
  const dialog = page.getByRole("dialog", { name: "Import" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("SQL, DBML, schema.rb or diagram file").fill(ordersSql);
  await dialog.getByRole("button", { name: "Read" }).click();
  await expect(dialog.locator("[data-import-counts]")).toBeVisible();
  await dialog.getByRole("button", { name: "Import", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Imported 1 table")).toBeVisible();
  await expect(tableNode(page, "orders")).toBeVisible();
}

/**
 * Ctrl/Cmd+S, the saved status, and both tables in the document the server holds. Autosave (20
 * seconds) may have saved first, so the spec waits for the status rather than for a request.
 */
async function saveDiagram(page: Page, diagramId: string): Promise<void> {
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  const stored = await page.request.get(`/api/diagrams/${diagramId}`);
  expect(stored.status()).toBe(200);
  const { document } = (await stored.json()) as {
    document: { schema: { tables: { name: string }[] } };
  };
  expect(document.schema.tables.map((table) => table.name).sort()).toEqual(["customers", "orders"]);
}

test("SV-02.6 the image run with only a port and a volume sets up, signs in, creates a diagram, adds a table, imports SQL and keeps both after a reload", async ({
  page,
}) => {
  await setUpTheAdmin(page);
  expect(await signedInUser(page)).toMatchObject({ email: admin.email, role: "admin" });

  // Signed out (the session cookie gone), the start page asks to sign in.
  await page.context().clearCookies();
  expect(await signedInUser(page)).toBeNull();
  await signInTheAdmin(page);
  expect(await signedInUser(page)).toMatchObject({ email: admin.email });

  const diagramId = await createEmptyDiagram(page);
  await addCustomersTable(page);
  await importOrdersSql(page);
  await expect(tableCount(page)).toContainText(/(^|\D)2 tables/);
  await saveDiagram(page, diagramId);

  await page.reload();
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
  await expect(tableNode(page, "customers")).toBeVisible();
  await expect(tableNode(page, "orders")).toBeVisible();
  await expect(tableCount(page)).toContainText(/(^|\D)2 tables/);
});
