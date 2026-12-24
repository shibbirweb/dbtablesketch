// The playground (/draw) of the server build against the real binary (PG-01): the browser's
// diagram list and editor for everyone, apart from the server's diagrams, and closed by the
// admin's setting. Each test starts its own fresh server (server-fixture.ts) and sets it up
// through `request`, whose cookies are the admin's own, so the page starts signed out.
import AxeBuilder from "@axe-core/playwright";
import type { Page, Request } from "@playwright/test";

import {
  blogFile,
  blogFileText,
  blogId,
  dropFile,
  renameDiagram,
  saveInBrowser,
  withoutFileSystemAccess,
} from "../e2e/diagram-files";
import {
  admin,
  openInstanceSettings,
  openSignUpThroughApi,
  setUpThroughApi,
  signInPage,
} from "./account-steps";
import { storeOnlineShop } from "./diagram-steps";
import { expect, test } from "./server-fixture";

const playgroundLinkName = "Try without an account";

/**
 * What a playground page may ask the server's API: what its settings say (PG-01.5), and the
 * running server's source link that every page shows (SV-09.3).
 */
const allowedApiPaths = ["/api/playground", "/api/instance/public"];

/** Every request the page sends to a server from now on (not `blob:` and `data:` addresses). */
function recordRequests(page: Page): Request[] {
  const requests: Request[] = [];
  page.context().on("request", (request) => {
    if (request.url().startsWith("http")) {
      requests.push(request);
    }
  });
  return requests;
}

function savedDiagramNames(page: Page) {
  return page.getByRole("list", { name: "Your diagrams" }).getByRole("heading");
}

/** Creates a diagram from the playground's list, which opens in its editor. */
async function createPlaygroundDiagram(page: Page, diagramName: string): Promise<void> {
  await page.goto("/draw");
  await page.getByRole("button", { name: "New diagram" }).click();
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  await dialog.getByRole("textbox", { name: "Name" }).fill(diagramName);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/draw\/d\/[^/]+$/);
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
}

async function backToTheList(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await expect(page).toHaveURL(/\/draw$/);
}

async function setPlaygroundOpen(
  request: Parameters<typeof setUpThroughApi>[0],
  isOpen: boolean,
): Promise<void> {
  const answer = await request.put("/api/instance/settings", {
    data: { playground_open: isOpen },
  });
  expect(answer.status()).toBe(200);
}

async function expectNoAxeViolations(page: Page, where: string): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations, `${where}: ${JSON.stringify(results.violations, null, 2)}`).toEqual(
    [],
  );
}

for (const isSignedIn of [false, true]) {
  const visitor = isSignedIn ? "signed in" : "signed out";

  test(`PG-01.1 /draw lists this browser's diagrams and /draw/d/<id> edits them (${visitor})`, async ({
    page,
    request,
    server,
  }) => {
    await withoutFileSystemAccess(page);
    await setUpThroughApi(request);
    if (isSignedIn) {
      await signInPage(page, admin);
    }

    await page.goto("/draw");
    await expect(page).toHaveURL(`${server.origin}/draw`);
    await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();

    await createPlaygroundDiagram(page, "Shop orders");
    const editorAddress = page.url();
    await backToTheList(page);
    await expect(savedDiagramNames(page)).toHaveText(["Shop orders"]);

    // The editor's own address opens it too, and the card leads there.
    await page.goto(editorAddress);
    await expect(page.getByTestId("editor-title")).toHaveText("Shop orders");
    await backToTheList(page);
    await page.getByRole("link", { name: "Shop orders" }).click();
    await expect(page).toHaveURL(editorAddress);
  });
}

test("PG-01.1 Open file and a dropped file open in the playground's editor", async ({
  page,
  request,
  server,
}) => {
  await withoutFileSystemAccess(page);
  await setUpThroughApi(request);

  await page.goto("/draw");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (await chooser).setFiles(blogFile);
  await expect(page).toHaveURL(`${server.origin}/draw/d/${blogId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");

  await page.goto("/draw");
  await dropFile(page, { name: blogFile.name, text: blogFileText });
  await expect(page).toHaveURL(`${server.origin}/draw/d/${blogId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Blog");
});

test("PG-01.4 creating, editing, saving and reloading a playground diagram sends none of it to the server", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  const requests = recordRequests(page);

  await createPlaygroundDiagram(page, "Secret plans");
  await renameDiagram(page, "Secret plans, second draft");
  await saveInBrowser(page);
  await expect(page.getByTestId("saved-state")).toHaveText("saved now · in this browser");
  await page.reload();
  await expect(page.getByTestId("editor-title")).toHaveText("Secret plans, second draft");
  await backToTheList(page);
  await expect(savedDiagramNames(page)).toHaveText(["Secret plans, second draft"]);
  // Everything the app loads ahead is asked for by now.
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");

  expect(requests.length).toBeGreaterThan(0);
  const unexpectedRequests = requests
    .filter((sent) => {
      const address = new URL(sent.url());
      const isAllowedPath =
        !address.pathname.startsWith("/api/") || allowedApiPaths.includes(address.pathname);
      return address.origin !== server.origin || sent.method() !== "GET" || !isAllowedPath;
    })
    .map((sent) => `${sent.method()} ${sent.url()}`);
  expect(unexpectedRequests).toEqual([]);
});

test("PG-01.4 the server's diagrams and the playground's are not in each other's list", async ({
  page,
}) => {
  await storeOnlineShop(page);

  await createPlaygroundDiagram(page, "Playground sketch");
  await backToTheList(page);
  await expect(savedDiagramNames(page)).toHaveText(["Playground sketch"]);

  await page.goto("/");
  await expect(page.getByText("Online shop", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Playground sketch")).toHaveCount(0);
});

test("PG-01.5 /login links to the playground while it is open, and the admin closes it", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);

  await page.goto("/login");
  await expect(page.getByRole("link", { name: "Create an account" })).toBeVisible();
  const playgroundLink = page.getByRole("link", { name: playgroundLinkName });
  await expect(playgroundLink).toBeVisible();
  await expectNoAxeViolations(page, "/login with the playground's link");
  await playgroundLink.click();
  await expect(page).toHaveURL(`${server.origin}/draw`);
  await expect(page.getByRole("heading", { name: "Your diagrams", level: 1 })).toBeVisible();

  // The admin turns it off on the settings page.
  await signInPage(page, admin);
  await openInstanceSettings(page);
  const playgroundSwitch = page.getByRole("switch", { name: "Playground without an account" });
  await expect(playgroundSwitch).toBeChecked();
  await playgroundSwitch.uncheck();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("settings-saved")).toHaveText("Settings saved.");
  await page.reload();
  await expect(playgroundSwitch).not.toBeChecked();

  // Signed in, a closed playground leads to the dashboard.
  await page.goto("/draw");
  await expect(page).toHaveURL(`${server.origin}/`);
});

test("PG-01.5 a closed playground sends a signed-out visitor to /login, without its link", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  await setPlaygroundOpen(request, false);

  const playgroundAnswer = page.waitForResponse("**/api/playground");
  await page.goto("/draw/d/some-id");
  await expect(page).toHaveURL(`${server.origin}/login?next=%2Fdraw%2Fd%2Fsome-id`);
  expect(await (await playgroundAnswer).json()).toEqual({ open: false, table_cap: null });
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("link", { name: playgroundLinkName })).toHaveCount(0);
});

test("PG-01.1 the playground's list and editor pass axe", async ({ page, request }) => {
  await setUpThroughApi(request);

  await page.goto("/draw");
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
  await expectNoAxeViolations(page, "/draw");

  await createPlaygroundDiagram(page, "Shop orders");
  await expectNoAxeViolations(page, "/draw/d/<id>");
});
